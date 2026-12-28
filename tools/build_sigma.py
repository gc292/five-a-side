#!/usr/bin/env python3
"""Build the Sigma upload directories from the website source."""
import argparse, hashlib, pathlib, shutil
root=pathlib.Path(__file__).resolve().parents[1]
p=argparse.ArgumentParser();p.add_argument('destination',type=pathlib.Path);args=p.parse_args()
public=args.destination/'web'/'futebol';private=args.destination/'football-private'
public.mkdir(parents=True,exist_ok=True);private.mkdir(parents=True,exist_ok=True)
for source in (root/'private').glob('*.php'):
    if source.name=='config.php': continue
    shutil.copy2(source,private/source.name)
shutil.copy2(root/'private/schema.sql',private/'schema.sql')
shutil.copy2(root/'public/api.php',public/'api.php')
shutil.copytree(root/'public'/'fonts',public/'fonts',dirs_exist_ok=True)
icons = ['favicon.png','favicon-32.png','favicon-16.png']
for icon in icons:
    shutil.copy2(root/'public'/icon,public/icon)
assets = ['profiles.js','matchday.css','app.js','vote.js','style.css']
versions = {name: hashlib.sha256((root/'public'/name).read_bytes()).hexdigest()[:16] for name in assets+icons}
for name in ['index.html','vote.html',*assets]:
    text=(root/'public'/name).read_text(encoding='utf-8')
    if name.endswith('.html'):
        for icon in icons:
            text=text.replace('"'+icon+'"','"'+icon+'?v='+versions[icon]+'"')
        for asset in assets:
            text=text.replace('"/'+asset+'"','"'+asset+'?v='+versions[asset]+'"')
        text=text.replace('href="/"','href="./"')
    (public/name).write_text(text,encoding='utf-8')
shutil.copy2(root/'docs/sigma.md',args.destination/'SETUP.md')
shutil.copy2(root/'docs/seasons.md',args.destination/'seasons.md')
print(args.destination.resolve())
