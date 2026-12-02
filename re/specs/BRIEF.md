# Shared brief: reverse engineering "Squirrel Kombat" (Mac OS 9 PowerPC shareware fighting game, Monkey Farm Software, ~1999)

Goal of the overall project: re-implement the game as a JavaScript/Canvas web app, as faithfully as possible. Your job is to read part of the PowerPC disassembly and write a precise SPEC that a JS implementer can follow. Concrete numbers (frame indices, velocities, timers, damage, hitbox offsets, key codes, probabilities) matter most. Mark anything uncertain as UNSURE.

## Files (all already extracted; treat as read-only data)
- Annotated disassembly: /private/tmp/claude-501/-Users-andrusch-Library-Application-Support-Claude-scratch-workspaces-5f2aa19f-2b61-410d-9e3d-72e4f5417161-452e7d84-d5a9-45e7-a6ad-290155e90c0a-scratch-2026-12-02-aff965/5f24876c-4c54-4996-8550-dc4597d5ea64/scratchpad/pef/code_annot.asm  (57k lines). Functions are delimited by lines like ';===== HandleEd @0xf840 size 1472'. Extract one with: awk '/===== HandleEd /,/===== HandleSpeedy /' file
- Raw code section: /private/tmp/claude-501/-Users-andrusch-Library-Application-Support-Claude-scratch-workspaces-5f2aa19f-2b61-410d-9e3d-72e4f5417161-452e7d84-d5a9-45e7-a6ad-290155e90c0a-scratch-2026-12-02-aff965/5f24876c-4c54-4996-8550-dc4597d5ea64/scratchpad/pef/sec0_k0.bin ; data section (pattern-unpacked): /private/tmp/claude-501/-Users-andrusch-Library-Application-Support-Claude-scratch-workspaces-5f2aa19f-2b61-410d-9e3d-72e4f5417161-452e7d84-d5a9-45e7-a6ad-290155e90c0a-scratch-2026-12-02-aff965/5f24876c-4c54-4996-8550-dc4597d5ea64/scratchpad/pef/sec1_k2.bin
- Tools (python, run with python3): /private/tmp/claude-501/-Users-andrusch-Library-Application-Support-Claude-scratch-workspaces-5f2aa19f-2b61-410d-9e3d-72e4f5417161-452e7d84-d5a9-45e7-a6ad-290155e90c0a-scratch-2026-12-02-aff965/5f24876c-4c54-4996-8550-dc4597d5ea64/scratchpad/tools/ppc.py (disassembler), annot.py, loader.py (PEF relocs), rsrc.py (resource fork parser: rsrc.parse(path) -> {type:{id:(name,bytes)}}). Resource fork: /private/tmp/claude-501/-Users-andrusch-Library-Application-Support-Claude-scratch-workspaces-5f2aa19f-2b61-410d-9e3d-72e4f5417161-452e7d84-d5a9-45e7-a6ad-290155e90c0a-scratch-2026-12-02-aff965/5f24876c-4c54-4996-8550-dc4597d5ea64/scratchpad/ex/'Squirrel Kombat__Squirrel Kombat.rsrc'
- Decoded images: /Users/andrusch/Library/Application Support/Claude/scratch-workspaces/5f2aa19f-2b61-410d-9e3d-72e4f5417161/452e7d84-d5a9-45e7-a6ad-290155e90c0a/scratch-2026-12-02-aff965/squirrel-kombat/assets/cicn/<id>.png (1072 sprite frames, mostly 32x32, white background = transparent), /Users/andrusch/Library/Application Support/Claude/scratch-workspaces/5f2aa19f-2b61-410d-9e3d-72e4f5417161/452e7d84-d5a9-45e7-a6ad-290155e90c0a/scratch-2026-12-02-aff965/squirrel-kombat/assets/cicn.json ([id,name,w,h] list), /Users/andrusch/Library/Application Support/Claude/scratch-workspaces/5f2aa19f-2b61-410d-9e3d-72e4f5417161/452e7d84-d5a9-45e7-a6ad-290155e90c0a/scratch-2026-12-02-aff965/squirrel-kombat/assets/pict/<id>.png (backgrounds/UI, 640x480 or 1024x768). Sounds: /Users/andrusch/Library/Application Support/Claude/scratch-workspaces/5f2aa19f-2b61-410d-9e3d-72e4f5417161/452e7d84-d5a9-45e7-a6ad-290155e90c0a/scratch-2026-12-02-aff965/squirrel-kombat/assets/snd/<id>.wav. You can view PNGs with the Read tool to correlate frame numbers with poses.

## Conventions
- PowerPC, CodeWarrior. Args in r3..r10 (more on stack at 56(r1),60(r1)... in caller frame), return in r3, FP args f1..
- 'bl Name' = internal function; 'bl @Name' = Mac Toolbox import (e.g. @Random, @TickCount, @GetKeys).
- r2 = TOC. 'lwz rX,off(r2)' lines are annotated (g_<hex> = pointer to global at data-section offset hex; strings shown). 'addi rX,r2,off' = address of a global object located at data-section offset 0x8000+off (NOT annotated) — e.g. sprite-type structs in sDefSprites are at addi r3,r2,12272 etc.
- Floats: lfs/lfd from TOC constants; you can read the constant from sec1_k2.bin at offset 0x8000+off (big-endian float/double).
- Branch targets are absolute code addresses (hex) matching the left column.

## What is known so far
- Sprite struct (100 bytes) partially from sInitSprite(spr, picID r4, r5, r6, w r7, h r8, r9):
  +2 = r5, +4 = current frame (0..), +8 = 1, +10/+12/+14/+16 = rect top/left/bottom/right (shorts), +26 = width, +28 = height, +30 = base picID (cicn id), +36,+38 velocities? , +62=2, +64=2, +66 = r9, +68=0,+70=1, +80 = direction, +82,+84 = 1, +86 = 0, +88 = r6, +96 = 0.
  Player sprites also use +42, +54 (counter), +60 (player number 0..3), +64 (action/state, e.g. 13, 17), +80 direction (0/1).
- Hypothesis (very likely): drawn cicn id = base picID(+30) + frame(+4). E.g. HandleEd sets frame 64 during action 13 -> cicn 192 = translucent Ed (Teleport special).
- Characters (Handle* order): Dummy, Ed, Speedy, Ice, Invisible, Ninja, Mech, Kathy, OldSquirrel(=George), Phil(=Philbert), Super(=Super Squirrel), Corpse, Muskrat(=Military Muskrat).
  Approx cicn ranges: Ed 128-201, Speedy 202-269, Ice 270-338, Invisible 339-404, Ninja 405-479, Mech 480-571(+572-593 explosions/missiles), Kathy 594-666, George 667-756, Philbert 757-846, Super 847-913, Corpse 914-1007, Muskrat 1008-1092. UI 1093-1138, dead bodies 1139-1162, portraits 5000-5011, 6000-6011, 7000-7005, 1999-2005.
- Special move key patterns from the game's docs (< back, > forward, p punch, k kick, u uppercut, s spin kick, ^ jump):
  Ed: Machine Gun Nuts <<<>u, Tri Ball >>pp, Atomic Scatter <p>k>, Teleport pkpu
  Speedy: Speed By <>p, Hit and Run <<>k, Scorch <u<>k, Fire Ball <<>>s
  Ice: Ice Blast >>pu, Ice Fist <<>k, Ice Column pku, Sneak Attack ps^
  Invisible: Toggle Visibility <^<>p, Boxing Glove <<>>u, Fire Ball <<>>p, Ice Ball <<>>k
  Ninja: Chain Grab <<<>u, Random Teleport <pkkp, Ninja Stars >>>k>, Decoy >>ppk
  Mech: Power Fist <<>>u, Electric Blast <<<>s, Scatter Bomb >>p^, Missile <>>k
  Kathy: Sonic Scream <kk>, Tri-Heart Stasis >>p>k, Heart Bomb <<upk, Flower Power >>s>
  George: Drive By <>pku, Paralyzing Fart supk>, Cane Throw <>kp, False Teeth <<p<>
  Philbert: Pie <<>u, Earthquake pp>>u, Stomach pk>>, Chew 'em up and Spit 'em out p<<>p
  Super Squirrel: Fly p<>k^, Chase pppu>, Laser Eye Beam >>>k, Phone Booth <k>ku
  Corpse: Life Drain <<>>p, Body Explode u<>p^, Dark Beam <<>k, Summon Bats <ps>k
  Military Muskrat: Proximity Mine p<k>u, Grenade Attack >>us, Air Strike <<pk>, Chaser Missile s<<^>
- Hints in strings: 'Switch between Flying Side Kicks and Jump Spin Kicks according to distance', 'Use the Power Slam to attack from below', 4 normal moves + 4 combo moves + 4 specials per character, points double when opponent is hurt, Practice dummy, 2-on-2, tournament, radar, 'real-time physics', blood option, difficulty easy/medium/hard, round time 30/100/130/unlimited.

## Output
Write your spec as Markdown to the path given in your task. Be dense and concrete: tables of states/actions with frame indices and timings, formulas, constants. Include short pseudo-code (JS-like) for the key routines you analysed. Note the function/address you derived each fact from. Don't paste large raw asm. Do not modify any files other than your spec. Final reply: 5-10 line summary + path.
