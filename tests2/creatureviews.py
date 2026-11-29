# Pictures of creatures: deer, rabbits and a boar on open ground near the spawn point; close up; a school of fish under water.
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); game.creatures.trySpawn=()=>{}; game.creatures.clear(); game.time=0.28; }")
    shots = []
    snap = lambda: shots.append(Image.open(io.BytesIO(page.screenshot())))
    # a flat grassy spot: find one near spawn
    spot = page.evaluate("""()=>{ const g=game.world.generator; for(let r=4;r<200;r+=4) for(let a=0;a<24;a++){ const x=Math.round(Math.cos(a/3.8)*r), z=Math.round(Math.sin(a/3.8)*r), c=g.column(x,z);
        if(c.top!==BLOCK.grass) continue; let flat=true; for(let dx=-6;dx<=6;dx+=2) for(let dz=-10;dz<=2;dz+=2) if(Math.abs(g.column(x+dx,z+dz).h-c.h)>1 || g.treeRootedAt(x+dx,z+dz)) flat=false; if(flat) return [x,c.h+1,z]; } return null; }""")
    print('spot', spot)
    x, y, z = spot
    page.evaluate(f"""()=>{{ const C=game.creatures, h=(a,b)=>game.world.generator.column(a,b).h+1;
        C.add('deer', {x}-2.5, h({x}-3,{z}-8), {z}-7.5).yaw=0.6; C.add('deer', {x}+1.5, h({x}+1,{z}-9), {z}-8.5).yaw=-0.4; C.add('deer', {x}+3.5, h({x}+3,{z}-6), {z}-5.5).yaw=1.6;
        C.add('rabbit', {x}-1.5, h({x}-2,{z}-3), {z}-2.5).yaw=0.3; C.add('rabbit', {x}+0.5, h({x},{z}-4), {z}-3.5).yaw=2.4;
        C.add('boar', {x}-4.5, h({x}-5,{z}-4), {z}-3.5).yaw=-1.2;
        for(const c of C.list){{ c.k={{...c.k, speed:0, run:0, shy:false}}; c.state='idle'; c.timer=999; }}
        const p=game.player; Object.assign(p,{{x:{x}+0.5,y:{y},z:{z}+2.5,flying:true,yaw:0,pitch:-0.18}}); }}""")
    page.wait_for_timeout(4000); snap()
    page.evaluate(f"()=>{{ const p=game.player; Object.assign(p,{{x:{x}-1,y:{y}+0.2,z:{z}-1,yaw:0.35,pitch:-0.35}}); game.creatures.list[0].state='graze'; }}")
    page.wait_for_timeout(2500); snap()
    lake = page.evaluate("""()=>{ const g=game.world.generator, p=game.player; for(let r=8;r<300;r+=3) for(let a=0;a<48;a++){ const x=Math.round(p.x+Math.cos(a/7.64)*r), z=Math.round(p.z+Math.sin(a/7.64)*r);
        let n=0; for(let dx=-4;dx<=4;dx+=2) for(let dz=-4;dz<=4;dz+=2) if(g.column(x+dx,z+dz).h<50) n++; if(n>=25) return [x,z]; } return null; }""")
    page.evaluate(f"()=>{{ game.creatures.clear(); const p=game.player; Object.assign(p,{{x:{lake[0]}+0.5,y:52.5,z:{lake[1]}+4.5,flying:true,yaw:0,pitch:-0.05}}); }}")
    for _ in range(40):                                                  # (wait for the lake to load: creatures in unloaded land are let go)
        page.wait_for_timeout(1000)
        if page.evaluate("()=>game.world.isAreaLoaded(game.player.x, game.player.z, 2) && game.renderer.isAreaMeshed(Math.floor(game.player.x/16), Math.floor(game.player.z/16), 2)"): break
    page.evaluate(f"""()=>{{ const C=game.creatures, school={{x:{lake[0]}+0.5,y:52,z:{lake[1]}+0.5,goal:null,timer:999}}; C.schools.push(school);
        const f=TOOL_RULES.itemOf('raw_salmon').fish;
        for(let i=0;i<6;i++) C.add('fish', school.x, school.y, school.z, {{colours:f.colours, school, offset:[(i%3-1)*0.8,(i>2?0.6:-0.2),(i%2)*0.9-0.4]}}); }}""")
    page.wait_for_timeout(2500); snap()
    page.evaluate("()=>{ const p=game.player; p.y=52.2; p.z-=2.5; p.pitch=-0.1; }"); page.wait_for_timeout(2000); snap()
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H * 2)); [sheet.paste(im, ((i % 2) * W, (i // 2) * H)) for i, im in enumerate(shots)]
    sheet.save(S + 'creatures.png'); print('errors', errors[:3]); b.close()
