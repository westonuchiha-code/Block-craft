# Pictures of distant land: wide views where the land beyond the view distance shows (from a mountain top, high over the spawn
# point, along the ground, at sunset). Pass "off" to take the same pictures with distant land switched off, to compare.
import sys
from common import *
from PIL import Image
import io
S='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/'
ON = not (len(sys.argv) > 1 and sys.argv[1] == 'off')
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    page.evaluate(f"()=>{{ game.input.update = ()=>{{}}; game.input.state = game.input.emptyState(); game.settings.renderDistance=12; game.settings.distantLand={str(ON).lower()}; }}")
    shots = []
    def settle():
        last = -1
        for _ in range(240):
            page.wait_for_timeout(1000)
            fl = page.evaluate("()=>[game.renderer.farLand.tiles.size, game.renderer.farLand.inFlight.size]")
            done = page.evaluate("()=>game.world.isAreaLoaded(game.player.x, game.player.z, 8) && game.renderer.isAreaMeshed(Math.floor(game.player.x/16), Math.floor(game.player.z/16), 8) && !game.world.arrived.length")
            if done and (not ON or (fl[1] == 0 and fl[0] == last)): break
            last = fl[0]
        page.wait_for_timeout(1500)
        print('far tiles', page.evaluate("()=>[game.renderer.farLand.tiles.size, game.renderer.stats.farTriangles]"))
    def view(js):
        page.evaluate("()=>{ const p=game.player, g=game.world.generator; p.flying=true; " + js + " }"); settle(); shots.append(Image.open(io.BytesIO(page.screenshot())))
    view("p.x=2587.5; p.z=-256.5; p.y=g.column(2587,-257).h+4; p.yaw=2.6; p.pitch=-0.12; game.time=0.27;")
    view("p.x=0.5; p.z=0.5; p.y=165; p.yaw=0.7; p.pitch=-0.3; game.time=0.27;")
    view("p.x=0.5; p.z=0.5; p.y=g.column(0,0).h+8; p.yaw=-0.6; p.pitch=-0.05; game.time=0.27;")
    view("p.yaw=-1.6; p.pitch=-0.05; game.time=0.48;")
    W, H = shots[0].size
    sheet = Image.new('RGB', (W * 2, H * 2)); [sheet.paste(im, ((i % 2) * W, (i // 2) * H)) for i, im in enumerate(shots)]
    sheet.save(S + ('far.png' if ON else 'far_off.png')); print('errors', errors[:3]); b.close()
