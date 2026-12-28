<?php
declare(strict_types=1);
require __DIR__.'/../private/bootstrap.php';
function check(bool $ok,string $reason): void {
    if (!$ok) throw new RuntimeException($reason);
}
foreach ([[10,0,0,3],[0,0,10,-3],[3,0,0,0.27],[5,0,5,0],[0,10,0,0],[4,2,4,0],[0,0,0,0]] as [$w,$d,$l,$expected]) {
    $r=adjustments([50], [[$w,$d,$l]])[0];
    check(abs($r['raw']-$expected)<1e-12 && $r['delta']==0,'raw or single-player normalization');
}
foreach ([[50,50,50,0],[100,99.9,0,50],[0,100,100,50]] as $base) {
    $audit=adjustments($base,[[10,0,0],[0,0,6],[0,0,4]]);
    check(abs(array_sum(array_column($audit,'delta')))<1e-10,'zero sum');
    check($audit[3]['delta']==0,'inactive');
    foreach ($audit as $r) check($r['after']>=0 && $r['after']<=100,'range');
    if ($base[0]===50) check(abs($audit[0]['delta']-(3-1.44/1.52))<1e-12,'weighted full precision');
}
check(seasonYear('2026-12-31T23:59:59Z')===2026 && seasonYear('2027-01-01T00:00:00Z')===2027,'Lisbon boundary');
echo "PASS rating math, bounds, precision and dates\n";
