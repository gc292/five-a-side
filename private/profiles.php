<?php
declare(strict_types=1);

function profileMedia(string $id,string $field): never {
    if (!in_array($field,['portrait','banner'],true)) fail('Unknown image.',404);
    $image=row("SELECT $field AS data FROM player_profiles WHERE guild_id=? AND player_id=?",[gid(),$id]);
    if (!$image || !$image['data']) fail('Image unavailable.',404);
    header('Content-Type: image/jpeg');
    echo $image['data'];
    exit;
}

// Decode and re-encode the browser crop so no file metadata or arbitrary bytes are served.
function profileJPEG(mixed $value,string $field): ?string {
    if ($value===null) return null;
    $raw=is_string($value)?base64_decode($value,true):false;
    $info=$raw?@getimagesizefromstring($raw):false;
    [$w,$h]=$field==='portrait'?[384,384]:[1440,320];
    if (!$info || $info[2]!==IMAGETYPE_JPEG || $info[0]!==$w || $info[1]!==$h || !($im=@imagecreatefromstring($raw))) fail('Choose a valid photo.');
    ob_start();
    imagejpeg($im,null,88);
    $jpeg=ob_get_clean();
    if (!$jpeg) fail('Could not process image.');
    return $jpeg;
}

function profileWrite(string $route,array $body): array {
    $id=identifier($body['id']??null);
    $key=[gid(),$id];
    $invite=$route==='/api/profile/invite';
    $admin=$invite || ($body['admin']??false)===true;
    $password=$body['password']??null;
    if (!is_string($password) || $password==='') fail('Password required.',403);
    $hash=null;
    $token=$admin?null:($body['token']??null);
    if ($admin) {
        checkPassword('admin',$password,config()['admin_password']);
    } elseif ($token!==null) {
        if (!is_string($token)||!preg_match('/^[a-f0-9]{64}$/D',$token)) fail('Invalid invitation.',403);
        if (strlen($password)<12 || strlen($password)>72 || str_contains($password,"\0")) fail('Use a password of 12–72 bytes.');
    } else {
        $hash=row('SELECT password_hash FROM player_profiles WHERE guild_id=? AND player_id=?',$key)['password_hash']??null;
        verifyAttempt('profile',fn()=>$hash && strlen($password)<=72 && !str_contains($password,"\0") && password_verify($password,$hash));
    }
    return transaction(function() use ($key,$invite,$admin,$hash,$password,$token,$body) {
        if (!row('SELECT id FROM players WHERE guild_id=? AND id=?',$key)) fail('Unknown player.',404);
        $p=row('SELECT password_hash,invitation,expires_at,revision FROM player_profiles WHERE guild_id=? AND player_id=? FOR UPDATE',$key);
        if ($invite) {
            $secret=bin2hex(random_bytes(32));
            sql('INSERT INTO player_profiles(guild_id,player_id,invitation,expires_at) VALUES(?,?,?,?)
                 ON DUPLICATE KEY UPDATE invitation=VALUES(invitation),expires_at=VALUES(expires_at)',[...$key,hash('sha256',$secret),time()+86400]);
            return ['token'=>$secret];
        }
        if (!$admin) {
            if ($token!==null) {
                if (!$p || $p['expires_at']<=time() || !hash_equals((string)$p['invitation'],hash('sha256',$token))) fail('Invitation expired or already used.',403);
                sql('UPDATE player_profiles SET password_hash=?,invitation=NULL,expires_at=NULL WHERE guild_id=? AND player_id=?',[password_hash($password,PASSWORD_DEFAULT),...$key]);
            } elseif (!$hash || $hash!==($p['password_hash']??null)) fail('Sign in again.',403);
        }
        if (($body['revision']??null)!==(int)($p['revision']??0)) fail('Profile changed. Refresh and retry.',409);
        $shirt=$body['shirt']??null;
        if ($shirt!==null && (!is_int($shirt)||$shirt<1||$shirt>99)) fail('Choose a number from 1 to 99.');
        if (!$p) sql('INSERT INTO player_profiles(guild_id,player_id) VALUES(?,?)',$key);
        $set=['shirt=?','revision=revision+1'];
        $args=[$shirt];
        foreach (['portrait','banner'] as $field) if (array_key_exists($field,$body)) {
            $set[]="$field=?";
            $args[]=profileJPEG($body[$field],$field);
        }
        sql('UPDATE player_profiles SET '.implode(',',$set).' WHERE guild_id=? AND player_id=?',[...$args,...$key]);
        return ['saved'=>true];
    });
}
