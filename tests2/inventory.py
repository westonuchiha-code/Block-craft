# The inventory screen, driven by a simulated controller: Y opens it, RB / LB change tab, the D-pad moves, A then right then A
# puts an item on another hotbar slot, B closes it. Also: picking things up fills empty hotbar slots.
from common import *
import sys
with sync_playwright() as p:
    b, page, errors = open_game(p, 1920, 1080)
    page.evaluate("""()=>{ window.__pad={buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0],mapping:'standard',connected:true,id:'test'};
      navigator.getGamepads=()=>[window.__pad]; window.press=(i,ms=200)=>{ __pad.buttons[i].pressed=true; setTimeout(()=>__pad.buttons[i].pressed=false, ms); }; }""")
    start_world(page, 12345)
    r = {}
    page.evaluate("()=>{ ['dirt','cobblestone','oak_log','oak_planks','glass'].forEach((k,i)=>game.inventory.add(k, 3+i)); }")
    r['autofill'] = page.evaluate("()=>game.inventory.hotbar.slice(0,6)")
    def until(js, seconds=20):
        for _ in range(seconds * 7):
            if page.evaluate(js): return True
            page.wait_for_timeout(150)
        return False
    def step(button, cond):                                                 # hold the button until it has done its job, then let go
        page.evaluate(f"()=>{{ __pad.buttons[{button}].pressed=true; }}")      # (frames are slow here: a short press can fall between two)
        ok = until(cond)
        page.evaluate(f"()=>{{ __pad.buttons[{button}].pressed=false; }}")
        page.wait_for_timeout(1500)                                         # a frame or two with it up, before the next press
        return ok
    r['opened'] = step(3, "()=>game.state==='inventory'")                   # Y
    if not r['opened']: print('not opened', page.evaluate("()=>[game.state, game.input.mode, !!game.input.pad]")); sys.exit(1)
    S = "game.screens.active"
    step(5, f"()=>{S}.tab===1"); r['tab after RB'] = page.evaluate(f"()=>{S}.tab")             # RB: Materials (empty)
    r['empty text'] = page.evaluate("()=>document.querySelector('.inv-empty')?.textContent")
    step(4, f"()=>{S}.tab===0"); r['tab after LB'] = page.evaluate(f"()=>{S}.tab")             # LB: back to Blocks
    step(15, f"()=>{S}.focus===1"); r['focus after right'] = page.evaluate(f"()=>{S}.focus")   # D-pad right: the second item
    second = page.evaluate(f"()=>{S}.items[1]")
    r['assigning'] = step(0, f"()=>{S}.assigning")                          # A
    start_slot = page.evaluate(f"()=>{S}.slot")
    step(15, f"()=>{S}.slot!=={start_slot}")                                # right: the next slot
    step(0, f"()=>!{S}.assigning")                                          # A: put it there
    r['moved to'] = [second, page.evaluate(f"()=>game.inventory.hotbar.indexOf('{second}')"), (start_slot + 1) % 9]
    page.screenshot(path='/tmp/claude-0/-home-user-Block-craft/49148b77-0114-5300-b5b9-1304725e4d54/scratchpad/inventory_after.png')
    r['closed'] = step(1, "()=>game.state==='playing'")                     # B: close
    if not r['closed']: print('not closed:', page.evaluate("()=>[game.state, game.input.mode, game.screens.stack.length, game.screens.active?.assigning, game.screens.active?.tab, JSON.stringify(game.input.padPrev)]"))
    print(r, 'errors', errors[:3])
    ok = (r['autofill'] == ['dirt', 'cobblestone', 'oak_log', 'oak_planks', 'glass', None] and r['opened'] and r['tab after RB'] == 1
          and r['empty text'] == 'Nothing here yet.' and r['tab after LB'] == 0 and r['focus after right'] == 1 and r['assigning']
          and r['moved to'][1] == r['moved to'][2] and r['closed'] and not errors)
    print('INVENTORY OK' if ok else 'INVENTORY FAIL')
    b.close()
    sys.exit(0 if ok else 1)
