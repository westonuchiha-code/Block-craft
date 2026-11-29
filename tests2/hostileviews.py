# Pictures of the hostile creatures: zombie, skeleton, spider, bear and bats, by day (to see them) and at night by torchlight.
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); game.creatures.trySpawn=()=>{}; game.creatures.clear(); }")
    shots = []
    snap = lambda: shots.append(Image.open(io.BytesIO(page.screenshot())))
    page.evaluate("""()=>{ const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-10;x<=x0+10;x++) for(let z=z0-14;z<=z0+4;z++) w.setBlock(x,y0-1,z,BLOCK.grass);
        for(const [dx,dz] of [[-4,-4],[3,-4],[0,-9],[-6,-10],[5,-10]]) w.setBlock(x0+dx,y0,z0+dz,BLOCK.torch);
        const C=game.creatures, add=(k,dx,dz,yaw,dy=0)=>{ const c=C.add(k,x0+0.5+dx,y0+dy,z0+0.5+dz); c.yaw=yaw+Math.PI; c.k={...c.k, speed:0, run:0, aggro:0}; c.timer=999; return c; };
        add('zombie',-2.5,-5,0.3); add('skeleton',1.5,-5.5,-0.3); add('spider',-1,-2.5,0.2); add('bear',4.5,-8,-0.8);
        add('bat',-4,-6,0.5,2.2); add('bat',-3,-7,1.2,2.8);
        Object.assign(p,{x:x0+0.5,y:y0+0.6,z:z0+2.5,flying:true,yaw:0,pitch:-0.12}); game.time=0.27; game.player.dead=false; }""")
    page.wait_for_timeout(4000); snap()
    page.evaluate("()=>{ game.time=0.75; }"); page.wait_for_timeout(2500); snap()
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H)); [sheet.paste(im, (i * W, 0)) for i, im in enumerate(shots)]
    sheet.save(S + 'hostiles.png'); print('errors', errors[:3]); b.close()
