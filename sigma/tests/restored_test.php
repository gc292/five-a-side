<?php
declare(strict_types=1);
ob_start();
require __DIR__.'/ratings_test.php';
if (PHP_SAPI!=='cli' || getenv('ISOLATED_RESTORE')!=='yes' || !isset($argv[1])) exit(2);
function tableCount(string $table): int {
    return (int)row("SELECT COUNT(*) n FROM $table WHERE guild_id=?",[gid()])['n'];
}
try {
    transaction(function() use ($argv) {
        $s=initializeHistory($argv[1]);
        check(initializeHistory($argv[1])===$s,'import repeat');
        $games=seasonGames();
        check(count($games)===13,'13 matches');
        $original=rosterRatings();
        $snapshots=rows('SELECT * FROM division_ratings ORDER BY division_id,player_id');
        check(count($snapshots)===130,'130 snapshot slots');
        foreach (['1'=>5,'2'=>8,''=>13] as $gen=>$n) {
            $_GET=['season'=>'2026','generation'=>(string)$gen];
            check(array_sum(array_column(allPlayerStats(true),'games'))===10*$n,'generation stats');
            check(count(dispatch('/api/history','GET',[])['matches'])===min(12,$n),'history');
        }
        $_GET=[];
        rollover(2027);
        $after=rosterRatings();
        $s=seasonState();
        $initial=row("SELECT * FROM rating_cycles WHERE kind='initial' AND guild_id=?",[gid()]);
        check(json_decode($initial['match_ids'],true)===$s['groups'][2],'eligible games only');
        check(count($s['closed'])===1 && $s['pending']===0 && abs(array_sum($after)-array_sum($original))<1e-10,'opening balance');
        check(array_sum(array_column(allPlayerStats(true),'games'))===0,'new stats');
        foreach (allPlayerStats(true) as $p) {
            check($p['details']['previousEnd']==$original[$p['id']],'previous season');
            check(abs($p['delta']-($after[$p['id']]-$original[$p['id']]))<1e-10,'opening delta');
        }
        rollover(2027);
        check(seasonState()===$s,'rollover repeat');
        $players=array_slice(activePlayers(),0,10);
        $a=array_slice($players,0,5);
        $b=array_slice($players,5);
        $first=$a[0]['id'];
        $untouched=saveDivision($a,$b);
        for ($i=1;$i<=13;$i++) {
            $div=saveDivision($a,$b);
            $draft=uuid();
            $when=sprintf('2027-01-%02dT12:00:00.000000000Z',$i);
            sql("INSERT INTO drafts(id,guild_id,user_id,channel_id,action,status,division_id,team_size,goals_a,goals_b,played_at,revision) VALUES(?,?,'website','website','CREATE','READY',?,5,?,?,?,1)",[$draft,gid(),$div,$i<=10?1:0,$i<=10?0:1,$when]);
            $payload=['draftId'=>$draft,'revision'=>1];
            $m=seasonRequest('/api/results/confirm','POST',$payload);
            check($m===seasonRequest('/api/results/confirm','POST',$payload),'duplicate');
            check(seasonState()['pending']===$i%10,'global counter');
            check(abs(rosterRatings()[$first]-$after[$first]-($i>=10?3:0))<1e-10,'tenth game');
            if ($i===10) {
                check(matchRatings($div)['A'][0]==$after[$first],'10th snapshot');
                $players=array_slice(activePlayers(),0,10);
                $a=array_slice($players,0,5);
                $b=array_slice($players,5);
            }
        }
        check(matchRatings($untouched)['A'][0]==$after[$first],'unlogged snapshot');
        $_GET=['season'=>'all'];
        check(array_sum(array_column(allPlayerStats(true),'games'))===260,'all time');
        $_GET=[];
        rollover(2028);
        check(abs(rosterRatings()[$first]-$after[$first]-2.73)<1e-10,'partial denominator');
        $n=tableCount('rating_cycles');
        rollover(2028);
        rollover(2029);
        check(tableCount('rating_cycles')===$n,'empty season');
        $new=seasonRequest('/api/players','POST',['name'=>'Fixture '.uuid(),'rating'=>65.125]);
        $_GET=['season'=>'2026'];
        check(!in_array($new['id'],array_column(allPlayerStats(true),'id'),true),'no retroactive player');
        $_GET=[];
        $state=seasonState();
        sql('UPDATE matches SET goals_a=4 WHERE guild_id=? AND id=?',[gid(),$m['id']]);
        recalculate($state,2029,true);
        check(abs(rosterRatings()[$first]-$after[$first]-2.91)<1e-10,'corrected result');
        check(rosterRatings()[$new['id']]==65.125,'new rating survives replay');
        seasonRequest('/api/results/delete','POST',['id'=>$m['id'],'version'=>1]);
        check(abs(rosterRatings()[$first]-$after[$first]-2.88)<1e-10,'closed deletion replay');
        check(rows('SELECT * FROM division_ratings ORDER BY division_id,player_id LIMIT 130')===$snapshots,'immutable');
        check(seasonState()['legacy']===$s['legacy'] && seasonState()['voted']===$s['voted'],'generations intact');
        throw new LogicException('rollback fixtures');
    });
} catch (LogicException $e) {
    if ($e->getMessage()!=='rollback fixtures') throw $e;
    echo "PASS restored migration, snapshots, filters, cycles, rollover, additions and replay. Fixtures rolled back.\n";
}
