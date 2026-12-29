<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/bootstrap.php';
try {
    if (count($argv) !== 1) throw new RuntimeException('Usage: php install.php');
    $schema = file_get_contents(__DIR__.'/schema.sql');
    foreach (explode(';', $schema) as $statement) {
        if (trim($statement) !== '') sql($statement);
    }
    if ((int)row('SELECT version FROM schema_metadata WHERE id=1')['version'] !== 1) {
        throw new RuntimeException('Unsupported schema version.');
    }

    transaction(function () {
        if (row('SELECT guild_id FROM guild_settings WHERE guild_id=?', [gid()])) return;

        sql('INSERT INTO guild_settings(guild_id) VALUES(?)', [gid()]);
        $catalogue = [
            'Aster' => 88, 'Birch' => 86, 'Cedar' => 83.5, 'Dune' => 82,
            'Ember' => 81, 'Flint' => 79.5, 'Grove' => 78, 'Harbor' => 76,
            'Ivy' => 75, 'Jade' => 73, 'Kite' => 72.5, 'Lark' => 71,
            'Maple' => 68, 'Nova' => 67.5, 'Oak' => 65, 'Pine' => 64,
            'Quartz' => 63, 'Reed' => 62, 'Slate' => 60.5, 'Thorn' => 59,
            'Vale' => 57, 'Willow' => 55,
        ];
        $order = 0;
        foreach ($catalogue as $name => $rating) {
            sql('INSERT INTO players(guild_id,name,rating,roster_order) VALUES(?,?,?,?)',
                [gid(), $name, $rating, $order++]);
        }
    });
    echo "Schema ready. Existing data retained.\n";
} catch (Throwable $e) {
    fwrite(STDERR, 'Install failed: '.$e->getMessage()."\n");
    exit(1);
}
