<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require __DIR__.'/bootstrap.php';
try {
 if(count($argv)!==1) throw new RuntimeException('Usage: php install.php');
 $schema=file_get_contents(__DIR__.'/schema.sql');
 foreach(explode(';',$schema) as $statement)if(trim($statement)!=='')sql($statement);
 if((int)row('SELECT version FROM schema_metadata WHERE id=1')['version']!==1)throw new RuntimeException('Unsupported schema version.');
  transaction(function(){
   if(row('SELECT guild_id FROM guild_settings WHERE guild_id=?',[gid()]))return;
   sql('INSERT INTO guild_settings(guild_id) VALUES(?)',[gid()]);
   $catalogue=['Ribeiro'=>86,'Charola'=>86,'Salvador'=>80,'Francisco'=>73.8,'Caria'=>71.9,'Xavi'=>71.9,'Pedro'=>69.3,'Ronald'=>68.3,'Gui'=>67.9,'Miguel'=>67.3,'Sal'=>65,'André'=>59.1,'Filipe'=>58.1,'Rodrigo'=>56.4,'João'=>53.1,'Tiago'=>51.9,'Fontes'=>51.6,'Pipa'=>5];$order=0;
   foreach($catalogue as $name=>$rating)sql('INSERT INTO players(guild_id,name,rating,roster_order) VALUES(?,?,?,?)',[gid(),$name,$rating,$order++]);
  });echo "Schema ready. Existing data retained.\n";
} catch(Throwable $e){fwrite(STDERR,'Install failed: '.$e->getMessage()."\n");exit(1);}
