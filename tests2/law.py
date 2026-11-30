# The law: punching a farmer in front of witnesses makes you wanted (40) and the farmer runs off; others will not trade with you;
# a guard comes to arrest you: pay the fine. Killing a villager: 300, and the cells (5 days). Resisting arrest: 60 more, and the
# guard fights. Breaking the village's well in sight of a villager: 6. Bounties are saved with the world.
from common import *
import sys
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
    until("()=>game.creatures.list.filter(c=>c.kind==='villager').length===window.__v.houses.length", 120)
    # gather everyone round the plaza, standing still, the guard a little way off
    page.evaluate("""()=>{ const v=window.__v; game.creatures.list.filter(c=>c.kind==='villager').forEach((c,i)=>{ const a=i*0.8; c.x=v.cx+0.5+Math.cos(a)*(c.job==='guard'?10:3); c.z=v.cz+0.5+Math.sin(a)*(c.job==='guard'?10:3); c.y=v.g+1; c.state='idle'; c.timer=999; }); }""")
    face = """(job)=>{ const c=game.creatures.list.find(c=>c.kind==='villager' && c.job===job); const p=game.player; p.flying=true; p.x=c.x+1.4; p.z=c.z; p.y=c.y;
        p.yaw=Math.atan2(-(c.x-p.x), -(c.z-p.z)); p.pitch=Math.atan2((c.y+1.0)-p.eyeY, Math.hypot(c.x-p.x,c.z-p.z)); return !!c; }"""
    key = page.evaluate("()=>window.__v.key")
    page.evaluate(face, 'farmer')
    page.evaluate("()=>{ window.hold.attack=true; }"); page.wait_for_timeout(1200); page.evaluate("()=>{ window.hold.attack=false; }")
    r = {'bounty after assault': page.evaluate(f"()=>game.law.bounty['{key}']"), 'farmer flees': page.evaluate("()=>game.creatures.list.find(c=>c.job==='farmer').state")}
    r['toast'] = page.evaluate("()=>document.getElementById('toast').textContent")
    page.evaluate(face, 'blacksmith'); page.evaluate("()=>{ window.hold.usePressed=true; }"); page.wait_for_timeout(1200)
    r['smith refuses'] = page.evaluate("()=>[game.state, document.getElementById('toast').textContent.includes('wanted')]")
    # the guard comes
    page.evaluate("()=>{ game.player.flying=false; game.inventory.add('gold', 40); }")
    r['arrested'] = until("()=>game.state==='arrest'", 60)
    page.evaluate("()=>{ const it=game.screens.active.menu.items; it[0].onPress(); }")
    r['paid'] = page.evaluate(f"()=>[game.law.bounty['{key}']||0, game.inventory.count('gold'), game.state]")
    # murder, then the cells
    page.evaluate("()=>{ game.arrestCooldown=0; const c=game.creatures.list.find(c=>c.job==='villager'); c.health=1; }")
    page.evaluate(face, 'villager'); page.evaluate("()=>{ window.hold.attack=true; }"); page.wait_for_timeout(1500); page.evaluate("()=>{ window.hold.attack=false; game.player.flying=false; }")
    r['bounty after murder'] = page.evaluate(f"()=>game.law.bounty['{key}']")
    until("()=>game.state==='arrest'", 60)
    r['jail option'] = page.evaluate("()=>game.screens.active.menu.items[1].label")
    page.evaluate("()=>game.screens.active.menu.items[1].onPress()")
    r['after cells'] = page.evaluate(f"()=>[game.law.bounty['{key}']||0, +game.time.toFixed(2)]")
    # resisting
    page.evaluate("()=>{ game.arrestCooldown=0; }")
    page.evaluate(face, 'cleric'); page.evaluate("()=>{ window.hold.attack=true; }"); page.wait_for_timeout(1200); page.evaluate("()=>{ window.hold.attack=false; game.player.flying=false; game.vitals.health=20; }")
    until("()=>game.state==='arrest'", 60)
    page.evaluate("()=>game.screens.active.menu.items[2].onPress()")
    r['bounty after resisting'] = page.evaluate(f"()=>game.law.bounty['{key}']")
    r['guard fights'] = until("()=>game.vitals.health<20", 40)
    # vandalism: break the well in sight of the villagers
    page.evaluate(f"()=>{{ const v=window.__v; game.creatures.list.forEach(c=>{{ c.angry=0; }}); const b0=game.law.bounty['{key}']; game.breakBlock(v.cx+1, v.g, v.cz); window.__vd=game.law.bounty['{key}']-b0; }}")
    r['vandalism'] = page.evaluate("()=>window.__vd")
    page.evaluate("async ()=>{ await game.saveNow(); }")
    r['saved'] = page.evaluate(f"()=>game.record.bounty['{key}']>0")
    print(r, 'errors', errors[:3])
    ok = (r['bounty after assault'] == 40 and r['farmer flees'] == 'flee' and 'Wanted' in r['toast'] and r['smith refuses'] == ['playing', True]
          and r['arrested'] and r['paid'] == [0, 0, 'playing'] and r['bounty after murder'] == 300 and '5 days' in r['jail option']
          and r['after cells'] == [0, 0.27] and r['bounty after resisting'] == 100 and r['guard fights'] and r['vandalism'] == 6 and r['saved'] and not errors)
    print('LAW OK' if ok else 'LAW FAIL')
    b.close()
    sys.exit(0 if ok else 1)
