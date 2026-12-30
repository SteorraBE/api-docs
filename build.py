from pathlib import Path
import re, json, shutil, os, subprocess, tempfile, sys, zipfile
from xml.etree import ElementTree
from html import escape as esc
from collections import defaultdict, Counter
from markdown import markdown
from pygments import highlight
from pygments.lexers import get_lexer_by_name
from pygments.formatters import HtmlFormatter
import argparse

os.chdir(Path(__file__).parent)
out=Path("public")
parser=argparse.ArgumentParser()
parser.add_argument('--refresh',action='store_true',help='Refresh the API index and downloads from a built SteorraBE checkout')
parser.add_argument('--server',type=Path,default=Path('../SteorraBE'))
parser.add_argument('--refresh-api',action='store_true',help='Update API references and downloads without rebuilding converter assets')
args=parser.parse_args()
dist=Path('dist')
dist.mkdir(exist_ok=True)
kit="Steorra-API-1.2-Plugin-Kit.zip"
jar="steorra-api-1.2.jar"
if args.refresh or args.refresh_api:
    root=args.server.resolve()
    server=root/'steorra'
    if (server/'tools/build_version.py').is_file():
        sys.path.insert(0,str(server/'tools'))
        from build_version import packaged_version
        version=packaged_version(server)
    else:
        version=ElementTree.parse(server/'pom.xml').findtext('{*}version')
    artifact=server/'target'/f'steorra-{version}'
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['javac','-d',tmp,'ApiIndex.java'],check=True)
        subprocess.run(['javadoc','-quiet','-doclet','ApiIndex','-docletpath',tmp,'-classpath',f'{artifact}.jar','-sourcepath',server/'src/main/java','-subpackages','com.jaiden.steorra.api','-encoding','UTF-8'],check=True)
    if args.refresh:
        subprocess.run(['java','-cp',f'{artifact}.jar','ExportPalette.java'],check=True)
        subprocess.run([sys.executable,'island.py'],check=True)
    subprocess.run([sys.executable,server/'tools/package-plugin-kit.py'],check=True)
    shutil.copyfile(root/'dist'/kit,out/'downloads'/kit)
    shutil.copyfile(f'{artifact}-plugin-api.jar',out/'downloads'/jar)
    shutil.copyfile(root/'LICENSE',out/'downloads/LICENSE.txt')

from guides import groups, guides
icons=json.loads(Path('icons.json').read_text())
def ic(k):
    return f'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24">{icons[k]}</svg>'
def url(key):return '/'+key+'/' if key else '/'
titles={k:t for group,items in groups for k,t,i in items}
def snippet(lang,text,label=None):
    label=label or {'java':'Java','bash':'Terminal','text':'Console','yaml':'plugin.yml','xml':'pom.xml'}[lang]
    code=highlight(text.strip(),get_lexer_by_name(lang),HtmlFormatter(nowrap=True)).strip()
    return f'<div class="snippet"><div class="codebar">{ic("file-code-2")}{label}<button class="copy" type="button">{ic("copy")}<span>Copy</span></button></div><pre><code>{code}</code></pre></div>'
def md(body):
    blocks=[]
    def save(match):
        lang,src=match.groups()
        blocks.append(snippet(lang,src,'MyPlugin.java' if 'public final class MyPlugin' in src else None))
        return '\n\nPLACEHOLDER'+str(len(blocks))+'\n\n'
    body=re.sub(r'~~~(\w+)\n(.*?)~~~',save,body.replace(chr(96)*3,'~~~'),flags=re.S)
    body=markdown(body,extensions=['tables','toc'])
    for i,block in enumerate(blocks):body=body.replace('<p>PLACEHOLDER'+str(i+1)+'</p>',block)
    return body
def mini(href,label):
    return f'<a class="mini" href="{href}">{label}{ic("arrow-right")}</a>'
def page(key,content,desc,name=''):
    folder=out/key
    folder.mkdir(exist_ok=True,parents=True)
    section=key.split('/')[0]
    title=name or titles[section]
    tab=section if section in ['reference','examples','timings','converter','plugins','changes'] else ''
    tabs=''.join(f'<a class="{"sel" if tab==k else ""}" href="{url(k)}">{t}</a>' for k,t in [('','Guides'),('reference','API Reference'),('examples','Examples'),('plugins','Plugins'),('timings','Timings'),('converter','Converter'),('changes','Changes')])
    menu=''
    for group,items in groups:
        menu+=f'<div class="navgroup"><h3>{group}</h3>'
        for k,t,i in items:
            menu+=f'<a class="{"current" if section==k else ""}" href="{url(k)}">{ic(i)}{t}</a>'
        menu+='</div>'
    if key and section not in ('plugins', 'timings'):
        top='API reference' if section=='reference' and name else 'Documentation'
        up='/reference/' if top=='API reference' else '/'
        crumbs=f'<div class="crumb"><a href="{up}">{top}</a>{ic("chevron-right")}{title}</div>'
        content=f'<article class="article">{crumbs}<h1>{title}</h1><div class="lead">{desc}</div>{content}</article>'
    head='Steorra Plugin API' if not key else title+' · Steorra Docs'
    html=f'''<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{head}</title><meta name="description" content="{esc(re.sub('<[^>]+>','',desc))}">
<link rel="icon" href="/assets/mark.svg"><link rel="preload" href="/assets/inter.woff2" as="font" type="font/woff2" crossorigin>
<script>try{{if(localStorage.getItem('steorra-theme')==='light')document.documentElement.className='light'}}catch(e){{}}</script>
<link rel="stylesheet" href="/assets/site.css"><script src="/assets/site.js" defer></script></head>
<body><header><div class="top">
<button aria-label="Toggle navigation" id="hamb" aria-expanded="false">{ic("menu")}</button>
<a class="logo" href="/"><img width="31" height="33" src="/assets/mark.svg" alt="">Steorra<span>Docs</span></a>
<nav aria-label="Sections" class="tabs">{tabs}</nav>
<div class="icons"><button class="searchbtn" type="button" aria-label="Search documentation">{ic("search")}<span>Search docs...</span><kbd>Ctrl K</kbd></button>
<a href="https://github.com/SteorraBE/SteorraBE" aria-label="Steorra on GitHub">{ic("github")}</a>
<button id="theme" type="button" aria-label="Toggle light theme"><span class="sun">{ic("sun")}</span><span class="moon">{ic("moon")}</span></button></div>
</div></header>
<div class="shell"><aside><nav class="mobile">{tabs}</nav><nav aria-label="Documentation">{menu}</nav></aside>
<main>{content}<footer><a href="/">Steorra Docs · API 1.2</a><a href="/downloads/{jar}" download>Download API JAR {ic("download")}</a></footer></main></div>
<dialog aria-label="Search documentation"><div class="dialogtop">{ic("search")}<input autocomplete="off" id="query" aria-label="Search guides, classes, and methods" placeholder="Search guides, classes, and methods"><button id="dismiss"><kbd>Esc</kbd></button></div>
<div id="results"></div><div class="hint">↑ ↓ &nbsp; Navigate &nbsp; &nbsp; ↵ &nbsp; Open result &nbsp; &nbsp; Esc &nbsp; Close</div></dialog>
<template id="resulticon">{ic("hash")}</template></body></html>'''
    (folder/'index.html').write_text(html,encoding='utf8')
desc='Build Java plugins for Steorra 1.2.2 on Minecraft Bedrock 1.26.70. Create commands, handle events, and customize your world.'
home=f'''<section class="hero"><div class="intro"><div class="version"><div class="badge">API v1.2</div><span></span>Java 21</div>
<h1>Steorra Plugin <span>API</span></h1><p>{desc}</p>
<div class="actions"><a class="btn primary" href="/quickstart/">Get started {ic("arrow-right")}</a><a href="/downloads/{kit}" class="btn" download>{ic("download")}Download kit</a></div></div>
<div class="art"><img src="/assets/island.svg" alt="" fetchpriority="high"></div></section>
<div class="section-title"><h2>Explore the API</h2>{mini('/reference/','View all classes')}</div><div class="cards">'''
cards=[
('commands','square-terminal','5ce6b3','Register commands, parse arguments, and reply to players.'),
('events','zap','bd97ff','Listen for server events and control how actions are handled.'),
('items','box','ffb86d','Create custom items, define blocks, and manage drops.'),
('players','earth','67b9ff','Find players, manage worlds, and handle teleports.'),
('screens','panels-top-left','f294be','Build interactive menus, forms, and shared inventories.'),
('tasks','clock-3','65dedb','Schedule tasks and run background work off the tick thread.')]
for k,i,c,text in cards:
    home+=f'<a class="card" href="{url(k)}" style="--accent:#{c}"><div class="cardhead"><span>{ic(i)}</span>{ic("arrow-up-right")}</div><h3>{titles[k]}</h3><p>{text}</p></a>'
home+='</div><section class="after"><div class="section-title"><h2>Your first plugin</h2>'+mini('/examples/','More examples')+'</div><p class="sub">Register a listener in <code>onEnable()</code> to welcome players when they join.</p>'
home+=snippet('java','''package example;

import com.jaiden.steorra.api.event.PlayerJoinEvent;
import com.jaiden.steorra.api.plugin.Plugin;

public final class Welcome extends Plugin {
    public Welcome() { super("Welcome"); }

    @Override public void onEnable() {
        var api = getContext();
        api.listen(PlayerJoinEvent.class, event ->
            api.server().sendMessage(event.player().uniqueId(), "Welcome to Steorra!"));
    }
}''','Welcome.java')+'</section>'
page('',home,desc)
search=[]
def change_page():
    versions = sorted((p for p in Path('changes').glob('*.md') if re.fullmatch(r'\d+\.\d+\.\d+', p.stem)),
                      key=lambda p: tuple(map(int, p.stem.split('.'))), reverse=True)
    releases = [('v'+p.stem, 'Latest release' if i == 0 else 'Released', p) for i,p in enumerate(versions)]
    preview = Path('changes/next.md')
    if preview.exists():
        releases.append(('next', 'Unreleased', preview))
    kinds, actions, topics = set(), set(), set()
    release_html = []
    nav = '<nav class="release-jump" aria-label="Server releases">'
    for key,status,path in releases:
        title = 'Upcoming' if key == 'next' else key
        nav += f'<a href="#{key}">{title}</a>'
        signatures = defaultdict(list)
        counts = Counter()
        delta = path.with_suffix('.tsv')
        if delta.exists():
            for row in delta.read_text(encoding='utf8').splitlines():
                owner,category,member,sig = row.split('\t')
                signatures[owner].append(sig)
                counts[category] += 1
        intro, *blocks = re.split(r'(?m)^## (?!#)', path.read_text(encoding='utf8'))
        if not blocks:
            intro, sep, body = intro.partition('### ')
            blocks = ['Plugin API\n'+sep+body]
        search.append(['Changes '+title,'API changes','/changes/#'+key,intro])
        seen = set()
        sections = []
        jumps = []
        for block in blocks:
            topic, *entries = re.split(r'(?m)^### ',block.strip())
            topic = topic.strip()
            topics.add(topic)
            group = key+'-topic-'+re.sub('[^a-z0-9]+','-',topic.lower())
            jumps.append(f'<a href="#{group}">{esc(topic)} <span>{len(entries)}</span></a>')
            items = []
            for entry in entries:
                heading,body = entry.strip().split('\n',1)
                action,kind,symbol,*source = heading.split(' | ')
                anchor = key+'-'+re.sub('[^a-z0-9]+','-',symbol.lower()).strip('-')
                if anchor in seen or action not in ('Added','Changed','Existing','Removed') or len(source)>1:
                    raise ValueError(heading)
                seen.add(anchor)
                kinds.add(kind)
                actions.add(action)
                owner = source[0] if source else symbol.split('.')[0]
                ref = owner if owner in types else owner.split('.')[0]
                link = mini('/reference/'+ref+'/',ref+' reference') if ref in types else ''
                rows = ''
                terms = ''
                if source:
                    declarations = signatures.pop(owner)
                    terms = ' '.join(declarations)
                    rows = f'<details><summary>{len(declarations)} new declaration{"s" if len(declarations)!=1 else ""}</summary>'
                    rows += ''.join(f'<code>{esc(sig)}</code>' for sig in declarations)+'</details>'
                items.append(f'<section class="api-change" id="{anchor}" data-kind="{esc(kind)}" data-status="{action}">'
                             f'<div class="change-label"><span>{action}</span>{esc(kind)}</div>'
                             f'<div class="change-body"><h4><a href="#{anchor}">{esc(symbol)} {ic("link")}</a></h4>'
                             f'{md(body)}{rows}{link}</div></section>')
                search.append([action+' '+symbol,title+' changes','/changes/#'+anchor,
                               topic+' '+re.sub(r'\s+', ' ',body)+' '+terms])
            sections.append(f'<section class="change-topic" id="{group}" data-topic="{esc(topic)}"><h3>{esc(topic)} <small>{len(items)}</small></h3>'
                            +''.join(items)+'</section>')
        if signatures:
            raise ValueError(f'Unlisted declarations in {key}: {list(signatures)}')
        stats = ''
        if counts:
            stats = '<div class="change-stats">'+''.join(
                f'<span><strong>{counts[k]}</strong> {label}</span>' for k,label in
                [('type','types'),('Methods','methods'),('Constructors','constructors'),('Fields','fields')])+ '</div>'
        release_html.append(f'<section class="release-entry" id="{key}"><div class="release-overview">'
                            f'<div class="release-meta"><h2>{title}</h2><span class="badge">{status}</span></div>'
                            f'{md(intro)}{stats}</div><nav class="change-jumps" aria-label="{title} topics">'
                            +''.join(jumps)+'</nav>'+''.join(sections)+'</section>')
    def options(values):
        return ''.join(f'<option>{esc(v)}</option>' for v in sorted(values))
    content = nav + '<a href="#all">All releases</a></nav>'
    content += f"""<div class="change-tools">
        <label>{ic('search')}<input type="search" id="change-query" aria-label="Search changes" placeholder="Find a change or Java symbol"></label>
        <select id="change-topic" aria-label="Topic"><option value="">All topics</option>{options(topics)}</select>
        <select id="change-kind" aria-label="Change category"><option value="">All categories</option>{options(kinds)}</select>
        <select id="change-status" aria-label="Change status"><option value="">All changes</option>{options(actions)}</select>
        </div><div class="change-feedback"><span id="change-count" role="status"></span>
        <button id="change-reset" hidden>Clear filters</button></div>
        <div id="change-empty" hidden>No matching changes. Clear the filters or try <a href="#all">all releases</a>.</div>"""
    page('changes',content+''.join(release_html),'Track plugin API additions, gameplay changes and upgrade notes by server release.', 'Changes')


plugins=Path('plugins.html').read_text(encoding='utf8')
plugins=re.sub(r'@([a-z-]+)@',lambda m:ic(m.group(1)),plugins)
page('plugins',plugins,'Browse approved SteorraBE plugins, submit a GitHub release and track staff reviews.', 'Plugins')
search.append(['Plugin directory','Community','/plugins/','Browse download submit approve plugins staff review GitHub'])
converter=Path('converter.html').read_text(encoding='utf8')
for icon in ['earth','arrow-up','arrow-right','download','shield-check','file-box','refresh-cw']:
    converter=converter.replace('@'+icon+'@',ic(icon))
page('converter',converter,'Convert Java or Bedrock Overworld terrain into a SteorraBE world on your device.', 'World converter')
search.append(['World converter','Tool','/converter/','Java Bedrock Minecraft worlds ZIP mcworld .world WorldPainter MCA region LevelDB Steorra terrain import'])
viewer=Path('timings.html').read_text(encoding='utf8')
for icon in ['activity','file-text','arrow-right','shield-check','refresh-cw']:
    viewer=viewer.replace('@'+icon+'@',ic(icon))
page('timings', viewer, 'Check server speed, spot slow ticks and understand what to try next.', 'Timings viewer')
search.append(['Timings viewer','Tool','/timings/','Profiler report TPS MSPT heap CPU GC performance'])
order=[k for k in titles if k not in ('reference','examples')]
for k,(lead,body) in guides.items():
    html=md(body)
    search.append([titles[k],'Guide',url(k),lead+' '+' '.join(re.findall(r'<h2.*?>(.*?)</h2>',html))])
    if k in order:
        i=order.index(k)
        prev=order[i-1]
        nxt=order[i+1] if i+1<len(order) else 'reference'
        html+=f'<div class="pager"><a class="mini" href="{url(prev)}">{ic("arrow-left")}{titles[prev]}</a>{mini(url(nxt),titles[nxt])}</div>'
    page(k,html,lead)
types={}
members=defaultdict(list)
packages=defaultdict(list)
for line in Path('symbols.tsv').read_text(encoding='utf8').splitlines():
    pkg,name,category,key,sig=line.split('\t')
    if category=='type':
        types[name]=(pkg,sig)
        packages[pkg.split('.api.')[1]].append(name)
    else:members[name].append((category,key,sig))
notes={
'CommandTargets':'Resolve player names and selectors against a snapshot of initialized, connected players.',
'CommandOverload':'One accepted sequence of named command parameters. The first matching overload wins.',
'CommandParameter':'A required or optional argument in a command overload.',
'CommandPosition':'Resolve coordinates relative to a position and viewing direction.',
'TemporaryEffects':'Combine temporary effects from independent sources. The highest level for each effect wins.',
'TemporaryEffects.Type':'An effect supported by the temporary effects API.',
'Plugin':'Base class for the entry point named in plugin.yml.',
'PluginContext':'Owns registrations, background work, metadata and screens for a single plugin.',
'PluginServer':'Server operations available to a plugin through getContext().server().',
'PluginData':'String metadata persisted under the owning plugin’s data folder.',
'WorldService':'Manage persistent worlds through PluginContext.worlds(). Use the returned futures for completion and failure.',
'WorldLifecycleEvent.Action':'LOAD follows registration, SAVE follows an explicit save, and UNLOAD follows final closure.',
'WorldService.Definition':'Saved identity, terrain generator and spawn for a plugin world.',
'WorldService.Preset':'Built-in terrain choices. Build a safe platform before travelling to a VOID world.',
'WorldService.State':'The latest known lifecycle state for a world name.',
'PluginApi':'API version constants and supported descriptor versions.',
'PluginRegistration':'A handle for removing a plugin registration early.',
'PluginEntity':'A plugin-controlled actor with a supported Bedrock appearance.',
'CustomBlock':'A plugin-defined block identified by its world and position.',
'CustomInventory':'A 27-slot inventory for read-only menus or validated item transfers.',
'PluginScreen':'Player interfaces opened with PluginContext.show().',
'PlayerScreenSelectEvent':'Cancel to suppress a form or menu selection.',
'PlayerHotbarChangeEvent':'Cancellable before the player selects a new slot.',
'PlayerGameModeChangeEvent':'Cancellable before a command changes a player’s game mode.',
'CustomBlockEvent':'Notification that a custom block was placed or removed.',
'PluginLifecycleEvent':'Notification of plugin enable, disable or failure.',
'ItemBuilder':'Builds a server inventory stack with optional names, enchantments and metadata.',
'WorldRules':'Border and simulation settings for one world.',
'CommandNode':'A named command with a description, permission node and optional aliases.',
'Event':'Base class for Steorra events. Cancellation is effective only at cancellable dispatch points.'}
for line in Path('events.md').read_text(encoding='utf8').splitlines():
    match=re.match(r'\| .(\w+Event). \| (.*?) \|',line)
    if match:notes.setdefault(match[1],match[2].replace(chr(96),'').replace(';',' · ').rstrip('.')+'.')
methodnotes={'worlds':'Manage persistent worlds for this plugin. See the <a href="/worlds/">world lifecycle guide</a>.','show':'Open a form or a nearby chest view. The result contains a zero-based selection or is empty on dismissal.',
'registerItem':'Register a native item before player connections begin. Supply a namespaced ID and a stack size from 1 to 64.',
'registerBlock':'Associate a custom ID with a placeable base material. Register once during enable.',
'later':'Queue a task on the server thread after at least one tick.',
'supplyAsync':'Run work on the scheduler pool and return a future that carries the result or exception.',
'permission':'Declare a lowercase dotted permission node. Per-account rules override this default.',
'listen':'Subscribe to one exact event class. Close the returned registration to unsubscribe.',
'dependency':'Look up a declared, enabled dependency by its descriptor name.',
'spawn':'Attempt to spawn an owned entity at a valid standing position in a loaded chunk.',
'sync':'Queue work on the server tick thread.',
'async':'Submit work to the worker pool. The context cancels pending work on close.',
'repeatAsync':'Run a repeating worker task with an interval of 50 milliseconds per tick.',
'onClose':'Add a cleanup action. Actions run in reverse registration order.',
'data':'Return the plugin’s persistent key-value store.',
'server':'Access player, world and server actions for this plugin.'}
member_notes = {
    ('PlayerLocation','isInWorld'): 'Checks for the same World instance. A reloaded world with the same name is a different instance.',
    ('CommandTargets','select'): 'Returns all matches. A null selector defaults to @s. Throws IllegalArgumentException if there are no matches.',
    ('CommandTargets','single'): 'Throws IllegalArgumentException unless exactly one player matches.',
    ('CommandNode','of'): 'Create a command with typed overloads and an action. See the <a href="/commands/">command examples</a>.',
    ('CommandContext','argument'): 'Returns the parsed value or null if the named argument is absent.',
    ('TemporaryEffects','replace'): 'Replace one source with levels from 1 to 4. An empty map removes that source.',
    ('TemporaryEffects','clear'): 'Removes every source. Use replace with an empty map to remove only your own effects.',
    ('TemporaryEffects','level'): 'Returns the highest active level, or zero if the effect is absent.',
    ('PluginServer','resolveOfflineDeath'): 'Use the original disconnected session and feet coordinates. See <a href="/changes/#v1.2.2">offline death handling</a>.',
}
def linktypes(text,own):
    return re.sub(r'\b[A-Z][\w]*(?:\.[A-Z]\w*)*\b',lambda m: f'<a href="/reference/{m[0]}/">{m[0]}</a>' if m[0] in types and m[0]!=own else m[0],esc(text))
index='<input class="filter" type="search" aria-label="Filter types" placeholder="Filter by class or package"><p hidden id="empty">No matching types.</p>'
search.append(['API reference','Index','/reference/','packages types classes methods'])
for package in sorted(packages, key=lambda p:(p!='plugin',p)):
    index+=f'<section class="typegroup" id="{package}"><h2>{package}</h2><div class="types">'
    for name in sorted(packages[package]):
        index+=f'<a href="/reference/{name}/">{ic("box")}<span>{name}</span></a>'
    index+='</div></section>'
page('reference',index,f'Browse {len(types)} public types in {len(packages)} packages. Select a type for its declaration, members and imports.')
for name,(pkg,decl) in types.items():
    section=pkg.split('.api.')[1]
    target='reference/'+name
    search.append([name,section,url(target),pkg+' '+notes.get(name,'')])
    guide={'event':'events','player':'players','item':'items','world':'players','block':'items','command':'commands','scheduler':'tasks','nbt':'data','plugin':'lifecycle'}.get(section.split('.')[0],'structure')
    if name.startswith(('WorldService','WorldLifecycleEvent')): guide='worlds'
    guide={'PluginScreen':'screens','PluginData':'data','PluginEntity':'entities','CustomBlock':'items','CustomInventory':'screens'}.get(name.split('.')[0],guide)
    content=f'<div class="ref sign">{linktypes(decl,name)}</div>'+snippet('java','import '+pkg+'.'+name+';','Import')+mini(url(guide),'Guide · '+titles[guide])
    counts=Counter()
    for group in ['Constructors','Fields','Methods']:
        rows=[(key,sig) for cat,key,sig in members[name] if cat==group]
        if not rows:continue
        content+=f'<h2>{group}</h2>'
        for key,sig in sorted(rows):
            counts[key]+=1
            anchor=key+('-'+str(counts[key]) if counts[key]>1 else '')
            title=name+'.'+key if group!='Constructors' else name
            if group!='Constructors' and counts[key]==1:search.append([title,group[:-1],url(target)+'#'+anchor,sig])
            text=linktypes(sig,name)
            note=methodnotes.get(key) if name=='PluginContext' else None
            note=member_notes.get((name,key),note)
            if name=='WorldService':
                note='See <a href="/worlds/">persistent worlds</a> for ownership, thread rules and examples.'
            if (name,key)==('WorldManager','tickMaintenance'):
                note='Server-owned tick scheduling. Plugins should use WorldService for saves and unloads.'
            if (name,key)==('PluginServer','transferPlayer'):
                note='Wait for true before charging a player. Cross-dimension transfers complete after acknowledgement.'
            if (name,key)==('WorldManager','isRegistered'):
                note='Returns true only for the exact World instance registered under its UUID. A null argument, an unloaded world, or an older instance with the same UUID returns false. The check does not keep the world loaded.'
            content+=f'<div class="ref" id="{anchor}"><a class="anchor" aria-label="Link to {key}" href="#{anchor}">{ic("link")}</a>{text}'+(f'<p>{note}</p>' if note else '')+'</div>'
    content+=f'<div class="pager">{mini("/reference/#"+section,"Back to "+section)}</div>'
    page(target,content,esc(notes.get(name,pkg)),name)
change_page()
(out/'assets/search.json').write_text(json.dumps(search,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(types),'types,',len(search),'search records')

with zipfile.ZipFile(dist/'Steorra-API-1.2-Vercel.zip','w',zipfile.ZIP_DEFLATED) as bundle:
    for file in [Path('vercel.json'),Path('README.md'),Path('api/plugins.js'),*sorted(out.rglob('*'))]:
        if file.is_file():
            bundle.write(file,file.as_posix())
