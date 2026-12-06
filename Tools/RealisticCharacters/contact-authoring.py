"""Shared world-space, length-preserving contact for new authored art clips."""
import math
import bpy
from mathutils import Vector
from grips import hand_frame,natural_hand,solve_arm

def project_lens(point,c1,c2,a,b):
    # Exact convex two-ball projection, without a distant frontmost fallback.
    if (point-c1).length<=a and (point-c2).length<=b:return point.copy()
    def ball(c,r):
        d=point-c
        return c+d.normalized()*min(d.length,r)
    p=ball(c1,a)
    if (p-c2).length<=b:return p
    p=ball(c2,b)
    if (p-c1).length<=a:return p
    axis=c2-c1;d=axis.length
    if d>=a+b:raise RuntimeError('Unreachable disjoint arm spheres')
    axis.normalize();x=(a*a-b*b+d*d)/(2*d);center=c1+axis*x
    radial=point-center;radial-=axis*radial.dot(axis)
    if radial.length<1e-8:radial=axis.orthogonal()
    return center+radial.normalized()*math.sqrt(max(0,a*a-x*x))

def make_contact(rig,identifier,report):
    target=bpy.data.objects['Grip_support'].matrix_basis.translation+Vector((0,rig.data.bones['hand_r'].length,0))
    palm=bpy.data.objects['Grip_supportPalm'].matrix_basis.translation+Vector((0,rig.data.bones['hand_l'].length,0))
    frames={s:hand_frame(rig,s) for s in ['r','l']}
    grip=Vector(next(a['handLocalGrip'] for a in report['grip']['attachments'] if a['label']=='primary'))
    ranged=identifier in ['hunter','archer','gunner']
    def safe(q,axis,frame,forearm,barrel=False):
        def bend(rotation):return math.degrees((rotation@Vector((0,1,0))).angle(forearm))
        if bend(q)<=115:return q
        ideal=natural_hand(frame,axis,forearm,barrel=barrel)
        if bend(ideal)>115:return ideal
        lo=0.;hi=1.
        for _ in range(16):
            mid=(lo+hi)*.5
            if bend(q.slerp(ideal,mid))>115:lo=mid
            else:hi=mid
        return q.slerp(ideal,hi)
    def solve(primary=None,state=None,fps=240):
        bpy.context.view_layer.update()
        poses={s:{b:rig.pose.bones[b+'_'+s].matrix.copy() for b in ['upperarm','lowerarm','hand']} for s in ['r','l']}
        rotations={s:poses[s]['hand'].to_quaternion() for s in ['r','l']}
        axes={s:rotations[s]@frames[s]['along' if ranged and s=='r' else 'axis'] for s in ['r','l']}
        if primary is None:primary=poses['r']['hand']@grip
        forearms={s:(poses[s]['hand'].translation-poses[s]['lowerarm'].translation).normalized() for s in ['r','l']}
        lengths={s:sum(rig.data.bones[b+'_'+s].length for b in ['upperarm','lowerarm'])-.0002 for s in ['r','l']}
        for _ in range(12):
            for s in ['r','l']:rotations[s]=safe(rotations[s],axes[s],frames[s],forearms[s],ranged and s=='r')
            rr=rotations['r'];lr=rotations['l'];difference=rr@target-lr@palm
            wrist=project_lens(primary-rr@grip,poses['r']['upperarm'].translation,poses['l']['upperarm'].translation-difference,lengths['r'],lengths['l'])
            for s,p in [('r',wrist),('l',wrist+difference)]:
                _,elbow=solve_arm(rig,s,p,rotations[s],poses[s]['lowerarm'].translation)
                forearms[s]=(p-elbow).normalized()
        for s,p in [('r',wrist),('l',wrist+difference)]:solve_arm(rig,s,p,rotations[s],poses[s]['lowerarm'].translation,state,fps)
        bpy.context.view_layer.update()
        error=((rig.pose.bones['hand_r'].matrix@target)-(rig.pose.bones['hand_l'].matrix@palm)).length*rig.scale.x
        if error>.001:raise RuntimeError('Contact authoring error '+str(error))
        return error
    return solve
