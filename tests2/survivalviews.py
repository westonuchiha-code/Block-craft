# Pictures of survival: the HUD with hurt and hungry rows; air bubbles under water; the death screen; the sack and its beam.
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); game.inventory.add('stone_pickaxe'); game.inventory.add('cobblestone', 20); game.selected=0; }")
    shots = []
    snap = lambda: shots.append(Image.open(io.BytesIO(page.screenshot())))
    page.evaluate("()=>{ const v=game.vitals; v.health=13; v.food=7; game.player.pitch=-0.1; game.time=0.27; }"); page.wait_for_timeout(2500); snap()
    lake = page.evaluate("""()=>{ const g=game.world.generator, p=game.player; for(let r=8;r<300;r+=3) for(let a=0;a<48;a++){ const x=Math.round(p.x+Math.cos(a/7.64)*r), z=Math.round(p.z+Math.sin(a/7.64)*r);
        let n=0; for(let dx=-4;dx<=4;dx+=2) for(let dz=-4;dz<=4;dz+=2) if(g.column(x+dx,z+dz).h<52) n++; if(n>=25) return [x,z]; } return null; }""")
    page.evaluate(f"()=>{{ const p=game.player; Object.assign(p,{{x:{lake[0]}+0.5,z:{lake[1]}+0.5,y:52,flying:true,vx:0,vy:0,vz:0}}); game.vitals.air=4.5; game.vitals.tick=()=>{{}}; }}")
    for _ in range(60):
        page.wait_for_timeout(1000)
        if page.evaluate("()=>game.renderer.isAreaMeshed(Math.floor(game.player.x/16), Math.floor(game.player.z/16), 2)"): break
    page.wait_for_timeout(1500); snap()
    page.evaluate("()=>{ delete game.vitals.tick; const p=game.player; p.x=0.5; p.z=12.5; p.y=game.world.generator.column(0,12).h+1; p.flying=false; game.vitals.hurt(100); }")
    page.wait_for_timeout(2500); snap()
    page.evaluate("()=>{ const p=game.player, s=game.sacks.list[0]; game.screens.closeAll(); game.state='paused'; Object.assign(p,{x:s.x+5,z:s.z+5,y:s.y+2.5,yaw:Math.atan2(5,5),pitch:-0.25}); }")
    page.wait_for_timeout(3000); snap()
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H * 2)); [sheet.paste(im, ((i % 2) * W, (i // 2) * H)) for i, im in enumerate(shots)]
    sheet.save(S + 'survival.png'); print('errors', errors[:3]); b.close()
