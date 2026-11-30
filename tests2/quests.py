# Taverns, notice boards and work: every village has a tavern (an innkeeper) and a notice board. Using the board offers a hunt;
# taken, it shows in the Work tab; near the den the beast appears, half again as tough; killed, a guard of the village pays.
# A shopkeeper's Work row asks for goods; handing them over pays. The innkeeper rents a room (sleep to dawn, a day passes) and
# tells of the nearest village. Work not done in time is lost. Work and the day are saved with the world.
from common import *
import sys
SHOTS = '/home/user/Block-craft/proof/'
with sync_playwright() as p:
    b, page, errors = open_game(p, 1280, 720)
    start_world(page, 12345)
    def until(js, seconds=60):
        for _ in range(seconds * 4):
            if page.evaluate(js): return True
            page.wait_for_timeout(250)
        return False
    page.evaluate("""()=>{ window.hold={}; game.input.update=()=>{ const s=game.input.emptyState(); Object.assign(s, hold); game.input.state=s; hold.usePressed=false; }; game.time=0.28;
        const v=game.world.generator.villages.villageInRegion(0,-1); window.__v=v; const p=game.player; Object.assign(p,{x:v.cx+3.5,z:v.cz+3.5,y:v.g+1,flying:false,vx:0,vy:0,vz:0}); game.vitals.safe=5; }""")
    r = {}
    r['villagers out'] = until("()=>game.creatures.list.filter(c=>c.kind==='villager').length===window.__v.houses.length", 120)
    r['innkeeper'] = page.evaluate("()=>game.creatures.list.some(c=>c.job==='innkeeper') && !!window.__v.tavernName")
    page.evaluate("()=>{ const v=window.__v; game.creatures.list.filter(c=>c.kind==='villager').forEach((c,i)=>{ const a=i*0.8; c.x=v.cx+0.5+Math.cos(a)*4; c.z=v.cz+0.5+Math.sin(a)*4; c.y=v.g+1; c.state='idle'; c.timer=999; }); }")
    face = """(job)=>{ const c=game.creatures.list.find(c=>c.kind==='villager' && c.job===job); const p=game.player; p.flying=true; p.x=c.x+1.4; p.z=c.z; p.y=c.y;
        p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+1.0)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); return !!c; }"""

    # the notice board: stand before it and press use
    r['board block'] = page.evaluate("()=>{ const [x,y,z]=window.__v.board; return game.world.getBlock(x,y,z)===BLOCK.notice_board; }")
    page.evaluate("""()=>{ const [x,y,z]=window.__v.board; const p=game.player; p.flying=true; p.x=x+0.5; p.y=y-0.6; p.z=z-2.2;
        p.yaw=Math.atan2(-(x+0.5-p.x), -(z+0.5-p.z)); p.pitch=Math.atan2((y+0.5)-p.eyeY, Math.hypot(x+0.5-p.x,z+0.5-p.z)); }""")
    page.wait_for_timeout(600)
    page.evaluate("()=>{ window.hold.use=true; window.hold.usePressed=true; }")
    r['board open'] = until("()=>game.state==='board'", 20)
    page.evaluate("()=>{ window.hold.use=false; }")
    page.wait_for_timeout(800)
    page.screenshot(path=SHOTS + 'rebuild_notice_board.png')
    r['offer'] = page.evaluate("()=>document.querySelector('.screen .subtitle')?.textContent")
    page.evaluate("()=>game.screens.active.menu.items[0].onPress()")
    r['hunt taken'] = page.evaluate("()=>[game.quests.list.length, game.quests.list[0]?.kind, game.state]")

    # the Work tab
    page.evaluate("()=>{ game.openInventory(); const s=game.screens.active; while(s.el.querySelector('.tabs .on').textContent!=='Work') s.nav('tabNext'); }")
    page.wait_for_timeout(600)
    r['work tab'] = page.evaluate("()=>document.querySelector('.work-row')?.textContent")
    page.screenshot(path=SHOTS + 'rebuild_work_tab.png')
    page.evaluate("()=>game.screens.active.nav('back')")

    # to the den: the beast is there; kill it
    page.evaluate("()=>{ const q=game.quests.list[0]; const p=game.player; p.flying=true; p.x=q.at[0]+30.5; p.z=q.at[1]+0.5; p.y=120; }")
    r['beast'] = until("()=>game.creatures.list.some(c=>c.questId===game.quests.list[0].id)", 120)
    r['tougher'] = page.evaluate("()=>{ const c=game.creatures.list.find(c=>c.questId); return c.health > c.k.health*1.4; }")
    page.evaluate("()=>{ const c=game.creatures.list.find(c=>c.questId); c.health=1; window.hold.attack=true; }")
    killer = """()=>{ const c=game.creatures.list.find(c=>c.questId); if(!c) return game.quests.list[0].state==='done';
        const p=game.player; p.x=c.x+1.6; p.z=c.z; p.y=c.y; p.vx=p.vy=p.vz=0;
        p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+c.k.size[1]/2)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); return false; }"""
    r['killed'] = until(killer, 40)
    page.evaluate("()=>{ window.hold.attack=false; }")
    until("()=>!game.creatures.list.some(c=>c.kind==='villager')", 20)      # (the village's people went in while we were away)

    # report to a guard
    page.evaluate("()=>{ const v=window.__v, p=game.player; p.x=v.cx+3.5; p.z=v.cz+3.5; p.y=v.g+1; }")
    until("()=>game.creatures.list.filter(c=>c.kind==='villager').length===window.__v.houses.length", 120)
    page.evaluate("()=>{ const v=window.__v; game.creatures.list.filter(c=>c.kind==='villager').forEach((c,i)=>{ const a=i*0.8; c.x=v.cx+0.5+Math.cos(a)*4; c.z=v.cz+0.5+Math.sin(a)*4; c.y=v.g+1; c.state='idle'; c.timer=999; }); }")
    reward = page.evaluate("()=>game.quests.list[0].reward")
    page.evaluate(face, 'guard'); page.wait_for_timeout(500); page.evaluate("()=>{ window.hold.usePressed=true; }")
    r['paid for hunt'] = until(f"()=>game.inventory.count('gold')==={reward} && game.quests.list.length===0", 20)

    # fetch work from the farmer
    page.evaluate(face, 'farmer'); page.wait_for_timeout(500); page.evaluate("()=>{ window.hold.usePressed=true; }")
    until("()=>game.state==='trading'", 20)
    r['work row'] = page.evaluate("()=>game.screens.active.rows[0].label")
    page.evaluate("()=>{ const s=game.screens.active; s.focus=0; s.nav('confirm'); }")
    r['fetch taken'] = page.evaluate("()=>[game.quests.list[0]?.kind, game.quests.list[0]?.item]")
    page.evaluate("()=>{ game.inventory.add('wheat', 10); const s=game.screens.active; s.nav('back'); }")
    page.evaluate(face, 'farmer'); page.wait_for_timeout(500); page.evaluate("()=>{ window.hold.usePressed=true; }")
    until("()=>game.state==='trading'", 20)
    r['hand over row'] = page.evaluate("()=>game.screens.active.rows[0].label")
    page.evaluate("()=>{ const s=game.screens.active; s.focus=0; s.nav('confirm'); }")
    r['handed in'] = page.evaluate("()=>[game.inventory.count('wheat'), game.inventory.count('gold'), game.quests.list.length]")
    page.evaluate("()=>game.screens.active.nav('back')")

    # the innkeeper: news, and a room at night
    page.evaluate(face, 'innkeeper'); page.wait_for_timeout(500); page.evaluate("()=>{ window.hold.usePressed=true; }")
    until("()=>game.state==='trading'", 20)
    r['inn rows'] = page.evaluate("()=>game.screens.active.rows.slice(0,2).map(r=>r.label)")
    page.evaluate("()=>{ const s=game.screens.active; s.focus=1; s.nav('confirm'); }")
    r['news'] = page.evaluate("()=>game.screens.active.message")
    page.wait_for_timeout(500)
    page.screenshot(path=SHOTS + 'rebuild_tavern.png')
    page.evaluate("()=>{ game.time=0.7; game.renderer.materials.uniforms.daylight.value=0.1; }")
    day0 = page.evaluate("()=>game.day")
    gold0 = page.evaluate("()=>game.inventory.count('gold')")
    page.evaluate("()=>{ game.renderer.materials.uniforms.daylight.value=0.1; const s=game.screens.active; s.focus=0; s.nav('confirm'); }")
    r['slept'] = until(f"()=>game.state==='playing' && game.day==={day0 + 1} && game.time<0.05", 20)
    r['room paid'] = page.evaluate(f"()=>{gold0}-game.inventory.count('gold')")

    # work not done in time is lost
    page.evaluate("()=>{ const c=game.creatures.list.find(c=>c.job==='cleric'); game.quests.take(game.quests.fetchOffer(c), game.day); game.newDay(5); }")
    r['expired'] = page.evaluate("()=>[game.quests.list.length, document.getElementById('toast').textContent]")
    page.evaluate("()=>{ const c=game.creatures.list.find(c=>c.job==='fisher'); game.quests.take(game.quests.fetchOffer(c), game.day); }")
    page.evaluate("async ()=>{ await game.saveNow(); }")
    r['saved'] = page.evaluate("()=>[game.record.quests.length, game.record.day]")
    print(r, 'errors', errors[:3])
    ok = (r['villagers out'] and r['innkeeper'] and r['board block'] and r['board open'] and 'den' in (r['offer'] or '')
          and r['hunt taken'] == [1, 'hunt', 'playing'] and 'Hunt the' in (r['work tab'] or '') and r['beast'] and r['tougher'] and r['killed']
          and r['paid for hunt'] and r['work row'].startswith('Work: bring 10 Wheat') and r['fetch taken'] == ['fetch', 'wheat']
          and r['hand over row'].startswith('Hand over 10 Wheat') and r['handed in'] == [0, reward + 35, 0]
          and r['inn rows'] == ['A room for the night', 'Ask for news'] and 'paces' in r['news'] and r['slept'] and r['room paid'] == 10
          and r['expired'][0] == 0 and 'Too late' in r['expired'][1] and r['saved'] == [1, day0 + 6] and not errors)
    print('QUESTS OK' if ok else 'QUESTS FAIL')
    b.close()
    sys.exit(0 if ok else 1)
