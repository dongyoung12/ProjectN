"""Author one character-specific frontal full-body flinch, preserving old clips."""
import bpy,json,math,sys,runpy,hashlib,re
from pathlib import Path
from mathutils import Vector,Quaternion
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(Path(__file__).parent))
from grips import solve_arm
make_contact=runpy.run_path(str(Path(__file__).with_name('contact-authoring.py')))['make_contact']
# AD pose sketches, not gameplay strength or stagger duration parameters.
PLAN={
 'hunter':('braced rifle',16,-3,2,7), 'vanguard':('armored brace',12,2,-1,5),
 'breaker':('heavy shoulder check',9,-4,2,4),'warden':('shield brace',10,3,-2,3),
 'archer':('light bow recoil',25,-5,3,9),'shade':('evasive shoulder recoil',28,6,-4,11),
 'gunner':('weighted cannon brace',13,-2,1,4),'binder':('asymmetric chain recoil',22,-7,3,10),
 'colossus':('heavy chest jolt',7,1,-1,3),'dancer':('twisting dual-blade recoil',26,-6,-4,12),
 'gravitist':('rings gathered inward',18,4,-2,8),'engineer':('tool arm brace',17,-4,2,7),
 'elementalist':('staff drawn to chest',20,-3,-2,9),'reaper':('long-weapon recoil',23,4,2,8),
 'shieldbearer':('tower-shield brace',8,-2,-1,2),'healer':('lantern staff gathered',17,3,2,7),
 'bomber':('bomb hand protected',20,5,-3,8),'lancer':('spear brace',18,-3,2,6),
 'illusionist':('light mirror recoil',27,-5,4,10),'geomancer':('hammer gathered inward',15,2,-2,6)}
MAGIC={'gravitist','elementalist','healer','geomancer'}
rig=next(o for o in bpy.context.scene.objects if o.type=='ARMATURE');identifier=rig.name.removesuffix('_rig');scene=bpy.context.scene
path=ROOT/'WebProto/arena/assets/realistic'/f'{identifier}-report.json';report=json.loads(path.read_text(encoding='utf8'))
style=re.search(r'\b'+identifier+r":\s*\{[^\n]*style:\s*'([^']+)'",(ROOT/'WebProto/arena/model.js').read_text(encoding='utf8')).group(1)
idle_name='Sword_Idle' if style in ['2h','1h','dual'] else 'Idle_Loop'
def signature(a):return hashlib.sha256(repr([(c.data_path,c.array_index,[(tuple(k.co),k.interpolation) for k in c.keyframe_points]) for l in a.layers for s in l.strips for bag in s.channelbags for c in bag.fcurves]).encode()).hexdigest()
old={a.name:signature(a) for a in bpy.data.actions if a.name.startswith('Realistic_') and a.name!='Realistic_Hit_Flinch'}
idle=bpy.data.actions['Realistic_'+idle_name];rig.animation_data.action=idle;rig.animation_data.action_slot=idle.slots[0];scene.frame_set(0);bpy.context.view_layer.update()
base={p.name:(p.location.copy(),p.rotation_quaternion.copy(),p.scale.copy(),p.matrix.to_quaternion()) for p in rig.pose.bones}
feet={n:(rig.matrix_world@rig.pose.bones[n].head) for n in ['foot_l','foot_r','ball_l','ball_r'] if n in rig.pose.bones}
fps=report['grip']['frameRate'];assert scene.render.fps==fps
duration=.4;sample_rate=max(120,fps);times=sorted(set([f/sample_rate for f in range(round(duration*sample_rate)+1)]+[duration*.3]));name='Realistic_Hit_Flinch'
existing=bpy.data.actions.get(name)
if existing:bpy.data.actions.remove(existing)
action=bpy.data.actions.new(name);action.use_fake_user=True;rig.animation_data.action=action
kind,pitch,yaw,lean,arm=PLAN[identifier];solve=make_contact(rig,identifier,report) if report['grip']['twoHand'] else None
previous={};state={};maximum_contact=0;maximum_foot=0;max_head=0;head_base=rig.pose.bones['head'].head.copy();head_points=[]
def smooth(t):return t*t*(3-2*t)
def envelope(t):return smooth(t/.3) if t<=.3 else 1-smooth((t-.3)/.7)
def turn(name,axis,degrees):
    p=rig.pose.bones[name];local=base[name][3].inverted()@Vector(axis)
    p.rotation_quaternion=p.rotation_quaternion@Quaternion(local,math.radians(degrees))
for f,time in enumerate(times):
    frame=time*fps;scene.frame_set(math.floor(frame),subframe=frame%1);amp=envelope(time/duration)
    for n,(loc,q,scale,_) in base.items():p=rig.pose.bones[n];p.location=loc;p.rotation_quaternion=q;p.scale=scale
    for n,factor in [('spine_01',.30),('spine_02',.45),('spine_03',.25)]:
        turn(n,(1,0,0),-pitch*amp*factor);turn(n,(0,0,1),yaw*amp*factor);turn(n,(0,1,0),lean*amp*factor)
    turn('neck_01',(1,0,0),pitch*.18*amp);turn('head',(1,0,0),pitch*.12*amp)
    for s,sign in [('r',1),('l',-1)]:
        turn('clavicle_'+s,(0,0,1),sign*arm*.25*amp)
        turn('upperarm_'+s,(1,0,0),arm*amp*(1 if s=='r' else .75))
        turn('upperarm_'+s,(0,0,1),sign*arm*.35*amp)
    bpy.context.view_layer.update()
    if amp>1e-8:
        if solve:maximum_contact=max(maximum_contact,solve(state=state,fps=fps))
        elif identifier in MAGIC:
            # Keep staff orientation while the wrist and elbow draw inward.
            for s in sorted({a['hand'][-1] for a in report['grip']['attachments']}):
                hand=rig.pose.bones['hand_'+s];wrist=hand.head.copy();target=rig.pose.bones['spine_03'].head+Vector((.10 if s=='r' else -.10,-.19,-.02))/rig.scale.x
                d=target-wrist
                if d.length>0:wrist+=d.normalized()*min(d.length,.055*amp/rig.scale.x)
                solve_arm(rig,s,wrist,hand.matrix.to_quaternion(),rig.pose.bones['lowerarm_'+s].head.copy())
    for p in rig.pose.bones:
        q=p.rotation_quaternion
        if p.name in previous and previous[p.name].dot(q)<0:q.negate()
        previous[p.name]=q.copy()
        for channel in ['location','rotation_quaternion','scale']:p.keyframe_insert(channel,frame=frame)
    bpy.context.view_layer.update()
    maximum_foot=max(maximum_foot,max(((rig.matrix_world@rig.pose.bones[n].head)-v).length for n,v in feet.items()))
    head_points.append((rig.pose.bones['head'].head-head_base).length*rig.scale.x)
assert maximum_foot<1e-5,maximum_foot
assert all(signature(bpy.data.actions[n])==v for n,v in old.items()),'Existing action changed'
for l in action.layers:
 for strip in l.strips:
  for bag in strip.channelbags:
   for c in bag.fcurves:
    for k in c.keyframe_points:k.interpolation='LINEAR'
row={'name':'Hit_Flinch','duration':duration,'frames':round(duration*fps)+1,'authoredKeys':len(times),'authoredSampleHz':sample_rate,'source':'Original ProjectN Blender-authored frontal flinch','style':kind,'baselineIdle':idle_name,'pitchDegrees':pitch,'twistDegrees':yaw,'sideLeanDegrees':lean,'armGatherDegrees':arm,'maxFootDisplacementM':maximum_foot,'maxSupportErrorM':maximum_contact,'peakHeadDisplacementNormalized':times[max(range(len(head_points)),key=lambda i:head_points[i])]/duration,'peakHeadDisplacementM':max(head_points),'existingActionsUnchanged':True,'lowerBodyConstant':True,'rootPelvisHorizontalAddedM':0,'supportContactRequired':bool(solve)}
report['authoredClips']=[row];report['animationClipCount']=19
report['grip']['clips']=[r for r in report['grip']['clips'] if r['name']!='Hit_Flinch']+[row]
if solve:
    report['grip']['contactClips']=sorted(set(report['grip']['contactClips'])|{'Hit_Flinch'})
report['flinch']={'status':'authored_pending_independent_QA','contract':'full-body frontal reaction, .4s, peak~.3, first/last match style idle0, feet/lower body constant, no added Root/pelvis horizontal travel; equipped props retained','clip':row}
path.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
rig.animation_data.action=idle;rig.animation_data.action_slot=idle.slots[0];scene.frame_set(0)
bpy.context.preferences.filepaths.file_preview_type='NONE';bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'.utmp/RealisticCharacters'/f'{identifier}.blend'),compress=True)
runpy.run_path(str(Path(__file__).with_name('export-grips.py')),run_name='__main__')
print('FLINCH_AUTHORED',identifier,json.dumps(row))
