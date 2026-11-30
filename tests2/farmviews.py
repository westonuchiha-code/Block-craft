# Pictures of farming: a field with a water channel and every crop in every stage; and the Food tab with the new dishes.
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("""()=>{ game.input.update=()=>{}; game.input.state=game.input.emptyState(); game.creatures.trySpawn=()=>{}; game.creatures.clear();
        const w=game.world, p=game.player, x0=Math.floor(p.x), z0=Math.floor(p.z), y0=200;
        for(let x=x0-9;x<=x0+9;x++) for(let z=z0-14;z<=z0+3;z++){ w.setBlock(x,y0-2,z,BLOCK.stone); w.setBlock(x,y0-1,z,BLOCK.grass); }
        for(let z=z0-12;z<=z0-1;z++) w.setBlock(x0,y0-1,z,BLOCK.water);
        const rows=[['wheat',8],['carrot',4],['potato',4],['onion',4]];
        rows.forEach(([crop,n],ri)=>{ for(let st=0;st<8;st++){ const x=x0-8+st, z=z0-2-ri*3; w.setBlock(x,y0-1,z,BLOCK.tilled_soil_wet); w.setBlock(x,y0,z,BLOCK[crop+'_'+Math.min(st,n-1)]);
          const x2=x0+1+st; w.setBlock(x2,y0-1,z,BLOCK.tilled_soil_wet); w.setBlock(x2,y0,z,BLOCK[crop+'_'+(n-1)]); } });
        for(let x=x0+1;x<=x0+8;x++) w.setBlock(x,y0-1,z0+1,BLOCK.tilled_soil);
        Object.assign(p,{x:x0+0.5,y:y0+3.5,z:z0+5.5,flying:true,yaw:0,pitch:-0.45}); game.time=0.28;
        const inv=game.inventory; for(const k of ['bread','baked_potato','vegetable_soup','fish_stew','fish_pie','carrot','potato','onion','grilled_trout','roast_venison']) inv.add(k,2);
        inv.add('wooden_hoe'); inv.add('water_bucket'); inv.add('wheat_seeds',5); game.selected=inv.hotbar.indexOf('wooden_hoe'); }""")
    page.wait_for_timeout(4000)
    a = Image.open(io.BytesIO(page.screenshot()))
    page.evaluate("()=>{ game.openInventory(); const s=game.screens.active; while(s.tab!==4) s.nav('tabNext'); }")
    page.wait_for_timeout(800)
    c = Image.open(io.BytesIO(page.screenshot()))
    W, H = a.size; out = Image.new('RGB', (W * 2, H)); out.paste(a, (0, 0)); out.paste(c, (W, 0)); out.save(S + 'farming.png')
    print('errors', errors[:3]); b.close()
