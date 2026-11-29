# Pictures of the hand: the bare arm, a block, a pickaxe, a torch, the fishing rod, and a pickaxe mid-swing; then a block in a
# dark cave beside a torch (the hand is lit like where the player stands).
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate("()=>{ game.input.update = ()=>{}; game.input.state = game.input.emptyState(); const p=game.player; p.pitch=-0.15; game.time=0.27; }")
    page.wait_for_timeout(2000)
    shots = []
    def hold(key, swing=None):
        page.evaluate(f"""()=>{{ const inv=game.inventory; if('{key}'!=='none'){{ inv.add('{key}'); inv.assign(0,'{key}'); }} else inv.hotbar[0]=null; game.selected=0; }}""")
        page.wait_for_timeout(1500)
        if swing is not None: page.evaluate(f"()=>{{ game.renderer.hand.swing={swing}; game.renderer.hand.update=(dt,b,l)=>{{ const h=game.renderer.hand; const s=h.swing; Object.getPrototypeOf(h).update.call(h,0,b,l); h.swing=s; }}; }}"); page.wait_for_timeout(1500)
        shots.append(Image.open(io.BytesIO(page.screenshot())))
    for k in ['none', 'oak_planks', 'stone_pickaxe', 'torch', 'fishing_rod']: hold(k)
    hold('stone_pickaxe', 0.35)
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 3, H * 2)); [sheet.paste(im, ((i % 3) * W, (i // 3) * H)) for i, im in enumerate(shots)]
    sheet.resize((W * 3 // 2, H)).save(S + 'hand.png'); print('errors', errors[:3]); b.close()
