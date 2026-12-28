<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') exit;
require __DIR__.'/bootstrap.php';
if (!in_array($argv[1]??'',['--preview','--apply','--correct'],true)) {
    fwrite(STDERR,"Usage: php migrate.php --preview|--apply [legacy-export.json] or --correct id version goalsA goalsB\n");
    exit(2);
}
try {
    transaction(function() use ($argv) {
        if ($argv[1]==='--correct') {
            $s=seasonState()??throw new RuntimeException('Run the historical migration first');
            if (count($argv)!==6) throw new RuntimeException('Expected id version goalsA goalsB');
            $m=row('SELECT * FROM matches WHERE guild_id=? AND id=? AND version=?',[gid(),identifier($argv[2]),goals($argv[3])]);
            if (!$m) throw new RuntimeException('Missing or stale match');
            sql('UPDATE matches SET goals_a=?,goals_b=?,version=version+1 WHERE id=? AND guild_id=?',[goals($argv[4]),goals($argv[5]),$m['id'],gid()]);
            version($s,'correction',now(),['original'=>$m],[$m['id']]);
            recalculate($s,max($s['year'],seasonYear(now())),true);
            return;
        }
        $s=initializeHistory($argv[2]??__DIR__.'/football-export.json');
        if ($argv[1]==='--apply') {
            rollover(seasonYear(now()));
            echo "History ready. Active season ".seasonState()['year']."\n";
            return;
        }
        $games=array_intersect_key(seasonGames(),array_flip($s['initial']));
        $names=array_column(rows('SELECT id,name FROM players WHERE guild_id=?',[gid()]),'name','id');
        echo "Player\tLegacy\tVoted\tBase\tG\tW\tD\tL\tWR\tWeight\tRaw\tDelta\t2027\n";
        $audit=cycleAudit($s['seed'],$games);
        foreach ($audit as $id=>$r) {
            echo implode("\t",[$names[$id],isset($s['legacy'][$id])?json_encode($s['legacy'][$id]):'—',isset($s['voted'][$id])?json_encode($s['voted'][$id]):'—',json_encode($r['before']),$r['games'],$r['wins'],$r['draws'],$r['losses'],
                $r['wr']===null?'—':sprintf('%.5f',$r['wr']),sprintf('%.2f',$r['weight']),sprintf('%.2f',$r['raw']),sprintf('%+.8f',$r['delta']),sprintf('%.8f',$r['after'])]),"\n";
        }
        echo "Sum ",array_sum(array_column($audit,'delta')),"\n";
        throw new LogicException('preview rollback');
    });
} catch (Throwable $e) {
    if ($e->getMessage()!=='preview rollback') {fwrite(STDERR,$e->getMessage()."\n");exit(1);}
}
