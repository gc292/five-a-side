<?php
return [
    'host'=>'db', 'database'=>'football', 'user'=>'football',
    'password'=>getenv('DB_PASSWORD'), 'guild_id'=>'local',
    'admin_password'=>getenv('FOOTBALL_ADMIN_PASSWORD'), 'secure_cookies'=>false,
];
