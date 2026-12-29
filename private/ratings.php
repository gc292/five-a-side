<?php
declare(strict_types=1);

// Project the weighted adjustment onto the feasible zero-sum interval.
// At a boundary, redistribute only among players with remaining capacity.
function adjustments(array $ratings, array $records): array {
    $audit = [];
    $rawSum = $weightSum = 0.0;
    foreach ($ratings as $id => $before) {
        [$wins,$draws,$losses] = $records[$id] ?? [0,0,0];
        $games = $wins + $draws + $losses;
        $wr = $games ? ($wins + 0.5*$draws)/$games : null;
        $weight = ($games/10)**2;
        $raw = 0.03*$games*($wins-$losses);
        $rawSum += $raw;
        $weightSum += $weight;
        $audit[$id] = compact('before','games','wins','draws','losses','wr','weight','raw');
    }
    $factor = $weightSum ? $rawSum/$weightSum : 0;
    $lo = -4.0;
    $hi = 4.0;
    for ($i=0; $i<64; $i++) {
        $sum = 0.0;
        foreach ($audit as &$r) {
            $delta = $r['raw'] - $r['weight']*$factor;
            $r['after'] = max(0.0,min(100.0,$r['before']+$delta));
            $r['delta'] = $r['after']-$r['before'];
            $sum += $r['delta'];
        }
        unset($r);
        if (abs($sum)<1e-11) return $audit;
        if ($sum>0) $lo=$factor; else $hi=$factor;
        $factor=($lo+$hi)/2;
    }
    throw new RuntimeException('Rating conservation failed');
}

function seasonYear(string $when): int {
    return (int)(new DateTimeImmutable($when))->setTimezone(new DateTimeZone('Europe/Lisbon'))->format('Y');
}

function seasonState(): ?array {
    $s=row('SELECT * FROM season_state WHERE guild_id=?',[gid()]);
    return $s ? json_decode($s['history'],true,512,JSON_THROW_ON_ERROR) : null;
}

function persistSeason(array $s): void {
    sql('INSERT INTO season_state VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE active_year=VALUES(active_year), history=VALUES(history), current_version=VALUES(current_version)',
        [gid(),$s['year'],json_encode($s,JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION),$s['version']]);
}

function version(array &$s,string $kind,string $date,array $values,array $ids=[],int $algorithm=0): void {
    $prior=$s['version'] ?: null;
    $s['version']++;
    sql('INSERT INTO rating_cycles(guild_id,season,version_id,previous_id,created_at,kind,effective_at,algorithm,match_ids,adjustments) VALUES(?,?,?,?,?,?,?,?,?,?)',
        [gid(),seasonYear($date),$s['version'],$prior,now(),$kind,$date,$algorithm,json_encode($ids),json_encode($values,JSON_THROW_ON_ERROR)]);
}

function snapshot(string $division,array $ratings,?int $version): void {
    $members=rows('SELECT player_id,team FROM division_players WHERE guild_id=? AND division_id=?',[gid(),$division]);
    $teams=[];
    foreach ($members as $m) $teams[$m['team']][$m['player_id']]=$ratings[$m['player_id']]??null;
    foreach ($teams as $team) {
        $avg=in_array(null,$team,true)?null:array_sum($team)/count($team);
        foreach ($team as $id=>$r) sql('INSERT INTO division_ratings VALUES(?,?,?,?,?)',[$division,$id,$r,$avg,$version]);
    }
}

function seasonGames(): array {
    $games=[];
    foreach (rows('SELECT m.id,m.division_id,m.played_at,m.recorded_at,m.goals_a,m.goals_b,d.player_id,d.team
        FROM matches m JOIN division_players d ON d.division_id=m.division_id AND d.guild_id=m.guild_id
        WHERE m.guild_id=? ORDER BY m.id,d.player_id',[gid()]) as $r) {
        $id=$r['id'];
        $games[$id]??=['date'=>$r['played_at'],'recorded'=>$r['recorded_at'],'division'=>$r['division_id'],
            'score'=>[(int)$r['goals_a'],(int)$r['goals_b']]];
        $games[$id][$r['team']][]=$r['player_id'];
    }
    return $games;
}

function cycleAudit(array $ratings,array $games): array {
    $stats=[];
    foreach ($games as $g) {
        [$a,$b]=$g['score'];
        foreach (['A'=>1,'B'=>-1] as $side=>$sign) {
            foreach ($g[$side] as $id) {
                if (!isset($ratings[$id])) throw new RuntimeException("Missing initial rating for player $id");
                $stats[$id]??=[0,0,0];
                $stats[$id][1-($a<=>$b)*$sign]++;
            }
        }
    }
    return adjustments($ratings,$stats);
}

function rosterRatings(): array {
    return array_map('floatval',array_column(rows('SELECT id,rating FROM players WHERE guild_id=? ORDER BY id',[gid()]),'rating','id'));
}

function initializeHistory(string $file): array {
    if ($state=seasonState()) return $state;
    $export=json_decode(file_get_contents($file),true,512,JSON_THROW_ON_ERROR);
    return importSeason($export['tables']['players']);
}

function importSeason(array $players): array {
    $legacy=[];
    $current=rosterRatings();
    foreach ($players as $p) {
        if ((string)$p['guild_id']===gid() && isset($current[$p['id']])) $legacy[$p['id']]=score($p['rating']);
    }
    $voted=array_map('floatval',array_column(rows('SELECT player_id,rating FROM player_rating_baselines WHERE guild_id=?',[gid()]),'rating','player_id'));
    $scope=row('SELECT * FROM match_rating_scope WHERE guild_id=?',[gid()]);
    $games=seasonGames();
    $groups=[1=>[],2=>[]];
    foreach ($games as $id=>$g) {
        $day=substr($g['date'],0,10);
        $gen=$day<='2026-11-08'?1:2;
        if (!$scope || $scope['historical_match_id']!=0 || $day>'2026-12-27' || seasonYear($g['date'])!==2026 || ($id<=$scope['historical_max_id'])!==($gen===1)
            || ($gen===2 && $day<'2026-11-15') || count($g['A'])!==5 || count($g['B'])!==5)
            throw new RuntimeException("Review match $id before importing");
        $groups[$gen][]=$id;
    }
    if (count($groups[1])!==5 || count($groups[2])!==8 || count($legacy)!==21 || count($voted)!==22 || array_diff_assoc($voted,$current))
        throw new RuntimeException('Unexpected history or changed baselines. Review before importing.');
    $s=['year'=>2026,'version'=>0,'legacy'=>$legacy,'voted'=>$voted,'groups'=>$groups,
        'initial'=>$groups[2],'seed'=>$current,'pending'=>0,'edits'=>[],'closed'=>[]];
    foreach ([1=>$legacy,2=>$voted] as $gen=>$ratings) {
        $ids=$groups[$gen];
        version($s,$gen===1?'legacy':'voting',min(array_column(array_intersect_key($games,array_flip($ids)),'date')),$ratings,$ids);
        foreach ($ids as $id) snapshot((string)$games[$id]['division'],$ratings,$gen);
    }
    // A later arrival has no voting baseline. Keep its known opening value separate.
    $s['observed']=['at'=>now(),'values'=>array_diff_key($current,$voted)];
    foreach ($current as $id=>$value) {
        sql('INSERT INTO season_ratings VALUES(?,?,?,?,?)',[gid(),$id,2026,$legacy[$id]??null,$value]);
    }
    persistSeason($s);
    return $s;
}

function applyCycle(array &$s,array &$ratings,array $batch,string $kind,string $date): void {
    if (!$batch) return;
    $key=hash('sha256',json_encode([$kind,$date,$batch,$ratings],JSON_THROW_ON_ERROR));
    if (isset($s['processed'][$key])) {
        $event=row('SELECT adjustments FROM rating_cycles WHERE guild_id=? AND version_id=?',[gid(),$s['processed'][$key]]);
        $audit=json_decode($event['adjustments'],true,512,JSON_THROW_ON_ERROR);
    } else {
        $audit=cycleAudit($ratings,$batch);
        version($s,$kind,$date,$audit,array_keys($batch),1);
        $s['processed'][$key]=$s['version'];
    }
    $s['closed'][]=$s['processed'][$key];
    foreach ($audit as $id=>$r) $ratings[$id]=$r['after'];
}

// Replay in registration order. A correction supersedes the old chain, never its snapshots.
function recalculate(array &$s,int $year,bool $corrected=false): void {
    $games=seasonGames();
    $byYear=[];
    foreach ($games as $id=>$g) $byYear[seasonYear($g['date'])][$id]=$g;
    $ratings=$s['seed'];
    if ($corrected) version($s,'correction',now(),['supersedes'=>$s['closed'],'results'=>$games]);
    $s['closed']=[];
    $s['pending']=0;
    $initial=array_intersect_key($games,array_flip($s['initial']));
    if ($year>=2027) {
        applyCycle($s,$ratings,$initial,'initial','2027-01-01T00:00:00.000000000Z');
    }
    for ($y=2027;$y<=$year;$y++) {
        $start=$ratings;
        $batch=[];
        $edits=$s['edits'][$y]??[];
        foreach ($byYear[$y]??[] as $id=>$g) {
            while ($edits && $edits[0]['afterId']<$id) {
                $values=array_shift($edits)['values'];
                $ratings=array_replace($ratings,$values);
                $start+=$values;
            }
            $batch[$id]=$g;
            if (count($batch)===10) {
                applyCycle($s,$ratings,$batch,'regular',$g['recorded']);
                $batch=[];
            }
        }
        foreach ($edits as $edit) {
            $ratings=array_replace($ratings,$edit['values']);
            $start+=$edit['values'];
        }
        if ($y<$year) applyCycle($s,$ratings,$batch,'closing',"$y-12-31T23:59:59.999999999Z");
        else $s['pending']=count($batch);
        foreach ($ratings as $id=>$r) {
            sql('INSERT INTO season_ratings VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE start_rating=VALUES(start_rating),end_rating=VALUES(end_rating)',
                [gid(),$id,$y,$start[$id],$r]);
        }
    }
    foreach ($ratings as $id=>$r) sql('UPDATE players SET rating=? WHERE guild_id=? AND id=?',[$r,gid(),$id]);
    $s['year']=$year;
    persistSeason($s);
}

function rollover(int $year): void {
    $s=seasonState();
    if ($s && $year>$s['year']) recalculate($s,$year);
}

function recordEdit(string $kind,array $before): void {
    $s=seasonState();
    if (!$s) return;
    $changed=array_filter(rosterRatings(),fn($r,$id)=>!isset($before[$id]) || $before[$id]!==$r,ARRAY_FILTER_USE_BOTH);
    if (!$changed) return;
    $date=now();
    version($s,$kind,$date,$changed);
    $year=$s['year'];
    $max=row('SELECT COALESCE(MAX(id),0) n FROM matches WHERE guild_id=?',[gid()])['n'];
    $s['edits'][$year][]=['at'=>$date,'version'=>$s['version'],'afterId'=>$max,'values'=>$changed];
    foreach ($changed as $id=>$value) {
        if ($year===2026) $s['seed'][$id]=$value;
        sql('INSERT INTO season_ratings VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE end_rating=VALUES(end_rating)',
            [gid(),$id,$year,$value,$value]);
    }
    persistSeason($s);
}

function seasonRequest(string $route,string $method,array $body): array {
    $s=seasonState();
    if (!$s) return dispatch($route,$method,$body);
    $year=max($s['year'],seasonYear(now()));
    if ($year>$s['year']) {
        recalculate($s,$year);
    }
    $edit=$method==='POST' && in_array($route,['/api/players','/api/players/rating','/api/players/vote','/api/voting'],true);
    if ($edit) $before=rosterRatings();
    $delete=$method==='POST' && $route==='/api/results/delete';
    if ($delete) {
        $old=row('SELECT * FROM matches WHERE guild_id=? AND id=?',[gid(),identifier($body['id']??null)]);
    }
    $confirm=$method==='POST' && $route==='/api/results/confirm';
    if ($confirm) $ready=row("SELECT id FROM drafts WHERE guild_id=? AND id=? AND status='READY'",[gid(),$body['draftId']??'']);
    $result=dispatch($route,$method,$body);
    if ($edit) recordEdit(match($route){
        '/api/players'=>'manual','/api/players/rating'=>'admin',default=>'vote'
    },$before);
    if ($delete) {
        version($s,'deletion',now(),['original'=>$old],[$old['id']]);
        recalculate($s,$year,true);
    } elseif ($confirm && $ready) {
        $date=row('SELECT played_at FROM matches WHERE id=? AND guild_id=?',[$result['id'],gid()])['played_at'];
        if (seasonYear($date)!==$year) fail('This historical season is closed for new results.',409);
        if ($year===2026) {
            if ($date<'2026-11-15') fail('Review historical ratings before adding legacy matches.',409);
            $s['groups'][2][]=(int)$result['id'];
            persistSeason($s);
            return $result;
        }
        if (++$s['pending']===10) recalculate($s,$year);
        else persistSeason($s);
    }
    return $result;
}

function period(): array {
    $s=seasonState();
    if (!$s) return ['',[],[]];
    $y=$_GET['season']??(string)$s['year'];
    $gen=$_GET['generation']??'';
    $years=range($s['year'],2026);
    if ($y!=='all' && !in_array($y,array_map('strval',$years),true)) fail('Invalid season.');
    if ($gen!=='' && ($y!=='2026'||!in_array($gen,['1','2'],true))) fail('Invalid generation.');
    $meta=['seasons'=>$years,'currentSeason'=>$s['year'],'remaining'=>$s['year']>=2027?10-$s['pending']:null];
    if ($y==='all') return ['',[],$meta];
    if ($gen!=='') {
        $ids=array_map('intval',$s['groups'][$gen]);
        return [' AND m.id IN ('.implode(',',$ids).')',[],$meta];
    }
    return [' AND m.played_at>=? AND m.played_at<?',["$y-01-01T00:00:00.000000000Z",($y+1).'-01-01T00:00:00.000000000Z'],$meta];
}

function historicalStats(array $stats): array {
    $s=seasonState();
    if (!$s) return $stats;
    $year=$_GET['season']??$s['year'];
    $gen=$_GET['generation']??'';
    $season=$year==='all'?$s['year']:$year;
    $entries=array_column(rows('SELECT * FROM season_ratings WHERE guild_id=? AND season=?',[gid(),$season]),null,'player_id');
    $previous=$year==='all'?[]:array_column(rows('SELECT player_id,end_rating FROM season_ratings WHERE guild_id=? AND season=?',[gid(),$season-1]),'end_rating','player_id');
    $first=array_column(rows('SELECT player_id,COALESCE(start_rating,end_rating) initial_value FROM season_ratings WHERE guild_id=? ORDER BY season DESC',[gid()]),'initial_value','player_id');
    foreach ($stats as $id=>&$p) {
        $entry=$entries[$id]??null;
        $legacy=$s['legacy'][$id]??null;
        $voted=$s['voted'][$id]??null;
        $start=$year==='all'?($first[$id]??null):($entry['start_rating']??null);
        if ($year==='all' && $legacy===null && isset($s['observed']['values'][$id])) $start=$s['observed']['values'][$id];
        $end=$entry['end_rating']??null;
        $p['rating']=match($gen){'1'=>$legacy,'2'=>$voted,default=>$end};
        $previousEnd=$previous[$id]??null;
        $baseline=$gen==='1'?$legacy:($previousEnd??$start);
        $p['delta']=$baseline===null || $p['rating']===null?null:$p['rating']-$baseline;
        $p['details']=compact('legacy','voted','start','end','previousEnd');
        if (!$p['games'] && (!$entry || ($gen && $p['rating']===null))) unset($stats[$id]);
    }
    unset($p);
    return $stats;
}

function matchRatings(string $id): array {
    $out=[];
    foreach (rows('SELECT d.team,r.rating,r.team_average FROM division_players d LEFT JOIN division_ratings r ON r.division_id=d.division_id AND r.player_id=d.player_id WHERE d.guild_id=? AND d.division_id=? ORDER BY d.position',[gid(),$id]) as $r) {
        $out[$r['team']][]=$r['rating'];
        $out['avg'.$r['team']]=$r['team_average'];
    }
    return $out;
}

// Manual results can be logged after the next cycle. Replay only events already effective.
function ratingsAt(array $s,string $played): array {
    $year=seasonYear($played);
    if ($year===2026) return [$s['voted'],2];
    $ratings=array_column(rows('SELECT player_id,start_rating FROM season_ratings WHERE guild_id=? AND season=?',[gid(),$year]),'start_rating','player_id');
    $versions=$s['closed'];
    foreach ($s['edits'][$year]??[] as $edit) {
        $versions[]=$edit['version'];
        if ($edit['at']>$played) foreach ($edit['values'] as $id=>$v) {
            if (!isset($s['seed'][$id]) && !row('SELECT player_id FROM season_ratings WHERE guild_id=? AND player_id=? AND season<?',[gid(),$id,$year])) unset($ratings[$id]);
        }
    }
    $version=null;
    foreach (rows('SELECT * FROM rating_cycles WHERE guild_id=? AND effective_at<=? ORDER BY effective_at,version_id',[gid(),$played]) as $event) {
        if (!in_array($event['version_id'],$versions,true)) continue;
        $version=$event['version_id'];
        if ($event['season']!=$year) continue;
        foreach (json_decode($event['adjustments'],true) as $id=>$value) {
            $ratings[$id]=$event['algorithm']?$value['after']:$value;
        }
    }
    return [$ratings,$version];
}
