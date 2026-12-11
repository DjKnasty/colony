"""Touch profiles against an isolated local preview. Only aggregate times are printed."""
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root='http://localhost:'+str(int(sys.argv[1]))+'/'
lag=int(sys.argv[2])
def page(ctx,url=root):
    p=ctx.new_page()
    p.set_default_timeout(30000)
    p.add_init_script(path=Path(__file__).with_name('timing.js'))
    p.goto(url)
    return p

def text(p,s):
    return p.get_by_text(s,exact=True).first

def tap(p,s):
    text(p,s).tap()

def room(browser):
    def profile():
        return browser.new_context(viewport=dict(width=390,height=844),is_mobile=True,
                                   has_touch=True,reduced_motion='reduce')
    a=page(profile())
    tap(a,'Play a friend')
    tap(a,'Fire Ants')
    tap(a,'Create invite')
    text(a,'Copy invite link').wait_for()
    link=next(line for line in a.locator('body').inner_text().splitlines() if line.startswith(root+'#room='))
    b=page(profile(),link)
    tap(b,'Leafcutter Ants')
    tap(b,'Join match')
    for p in [a,b]:
        tap(p,'Hide tips')
        text(p,'Turn 1').wait_for()
        p.evaluate('n=>timings.delay=n',lag)
    return a,b

def measure(p,action):
    p.evaluate('arm()')
    action()
    p.wait_for_function('timings.settled && timings.code===200')
    m=p.evaluate('timings')
    assert m['code']==200, m['code']
    return m

def elapsed(m,start,end):
    return round(m[end]-m[start]) if start in m and end in m else None

def durations(m):
    return dict(tapToPending=elapsed(m,'tap','pending'),tapToPendingFrame=elapsed(m,'tap','visible'),
                frameToHTTP=elapsed(m,'visible','reply'),frameToAcceptedUI=elapsed(m,'visible','settled'),
                httpPlusLag=elapsed(m,'tap','delivered'),
                tapToAcceptedUI=elapsed(m,'tap','settled'))

def drag(p):
    session=p.context.new_cdp_session(p)
    p.evaluate('timings.dragging=true')
    for i in range(6):
        session.send('Input.dispatchTouchEvent',dict(type='touchStart' if i==0 else 'touchMove',
            touchPoints=[dict(x=120+15*i,y=300,id=0)]))
        p.wait_for_timeout(32)
    session.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
    session.detach()
    p.wait_for_timeout(200)
    m=p.evaluate('timings')
    return dict(firstFrame=elapsed(m,'drag','dragFrame'),boardDraw=elapsed(m,'drag','dragDraw'))

def run(browser):
    a,b=room(browser)
    print('profiles ready, latency',lag,flush=True)
    a.wait_for_timeout(900)
    # Fire's scout and adjacent hex in the fixed 390 x 844 opening frame.
    a.touchscreen.tap(25,380)
    a.get_by_label('Expand ant orders').first.wait_for()
    moved=measure(a,lambda:a.touchscreen.tap(68,307))
    print('move',durations(moved),flush=True)
    if a.get_by_label('Deselect ants').count():
        a.get_by_label('Deselect ants').first.tap()
    assert a.evaluate('timings.posts')==1
    # The first press may review the newly idle scout. Only time the
    # actual submission in that case.
    a.evaluate('arm()')
    tap(a,'End Turn')
    a.wait_for_timeout(240)
    if a.evaluate('timings.posts')==1:
        label='End now' if text(a,'End now').count() else 'End Turn'
        first=measure(a,lambda:tap(a,label))
    else:
        a.wait_for_function('timings.settled && timings.code===200')
        first=a.evaluate('timings')
    text(a,'Waiting for friend').wait_for()
    text(a,'Turn 1').wait_for()
    print('end A',durations(first),flush=True)
    a.wait_for_function('timings.empty>0')
    # Keep the player's thinking time out of both intervals. Let B first
    # observe A's ready revision, so no stale-409 round trip skews the sample.
    b.evaluate('timings.empty=0')
    b.wait_for_function('timings.empty>0')
    second=measure(b,lambda:tap(b,'End Turn'))
    a.wait_for_function('timings.roundFrame')
    b.wait_for_function('timings.roundFrame')
    a.wait_for_timeout(400)
    mine=a.evaluate('timings')
    print('end B',durations(second),'remote update from B HTTP acceptance',
          dict(turnLabel=round(mine['roundFrame']-second['reply']),
               boardDraw=round(mine['roundDraw']-second['reply']) if 'roundDraw' in mine else None),flush=True)
    assert a.evaluate('timings.accepted')==2 and b.evaluate('timings.accepted')==1
    print('conflicts',a.evaluate('timings.conflicts')+b.evaluate('timings.conflicts'),flush=True)
    for p in [a,b]:
        text(p,'Turn 2').wait_for()
    if text(a,'Continue').count():tap(a,'Continue')
    a.wait_for_timeout(750)
    print('camera',drag(a),flush=True)
    a.context.close()
    b.context.close()

def recovery(browser):
    import re
    a,b=room(browser)
    print('two independent profiles',flush=True)
    a.wait_for_function('timings.empty>=2')
    a.wait_for_timeout(1200)
    a.evaluate('timings.draws=timings.empty=0')
    a.wait_for_function('timings.empty>=2')
    assert a.evaluate('timings.draws')==0, 'unchanged poll caused a redraw'
    print('two unchanged polls, zero board draws',flush=True)

    def materials(p):
        label=p.get_by_label(re.compile(r'^Materials \d+')).first.get_attribute('aria-label')
        return int(label.split()[1])
    def barricade():
        tap(a,'🐜 Nest')
        tap(a,'⛏ Chambers')
        button=a.get_by_label('Build Gate Barricade').first
        button.scroll_into_view_if_needed()
        return button

    old_balance=materials(a)
    button=barricade()
    # Touch twice while the first POST is still in flight. The test adapter
    # drops the response after the room has actually accepted the paid order.
    a.evaluate('timings.delay=800;timings.drop=true')
    button.tap()
    text(a,'Sending order…').wait_for()
    button.tap()
    text(a,'Gate Barricade built').wait_for()
    assert materials(a)==old_balance-4
    assert a.evaluate('timings.accepted===1 && timings.posts===1')
    print('double tap + lost response, one POST and one 4-Material debit',flush=True)
    a.get_by_label('Close',exact=True).first.tap(position={'x':20,'y':22})
    a.evaluate('timings.delay=0;timings.offline=true')
    text(a,'Retry now').wait_for()
    a.evaluate('timings.offline=false')
    tap(a,'Retry now')
    text(a,'End Turn').wait_for()
    print('offline, retry and unlocked',flush=True)
    tap(a,'End Turn')
    text(a,'Waiting for friend').wait_for()
    text(a,'Turn 1').wait_for()
    assert a.evaluate('timings.accepted===2')
    profile=a.context
    a.close()
    b.evaluate('timings.empty=0')
    b.wait_for_function('timings.empty>0')
    text(b,'Turn 1').wait_for()
    tap(b,'End Turn')
    text(b,'Turn 2').wait_for()
    assert b.evaluate('timings.accepted===1')
    a=page(profile)
    tap(a,'Play a friend')
    tap(a,'Resume last online match')
    text(a,'Turn 2').wait_for()
    text(a,'Fire Ants').wait_for()
    a.wait_for_function('timings.empty>0')
    assert a.evaluate('timings.posts===0')
    print('A waited and closed, B advanced once, A resumed Fire on turn 2 without a write',flush=True)
    a.evaluate('timings.expire=true')
    text(a,'Room expired').wait_for()
    count=a.evaluate('timings.polls')
    a.wait_for_timeout(2200)
    assert a.evaluate('timings.polls')==count
    profile.close()
    b.context.close()
    # The real expired invite response is also checked against the Worker DB.
    p=page(browser.new_context(has_touch=True),root+'#room=gone&invite=gone')
    tap(p,'Fire Ants')
    tap(p,'Join match')
    text(p,'Invalid or expired invite. Ask for a new link.').wait_for()
    p.context.close()
    print('terminal seat expiry and invalid invite passed',flush=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=[
        '--enable-unsafe-swiftshader','--disable-dev-shm-usage','--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding','--disable-background-timer-throttling'])
    try:
        (recovery if "--recovery" in sys.argv else run)(browser)
    except Exception as err:
        # Never print a Playwright call log with a room fragment or a DOM dump.
        import traceback
        point=[x for x in traceback.extract_tb(err.__traceback__) if x.filename==__file__][-1]
        raise SystemExit(f'{type(err).__name__} at {point.name} line {point.lineno}') from None
    finally:
        browser.close()
