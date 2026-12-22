"""The game's skeleton, and which captured joint drives each bone."""
BONES = ['hips','spine','chest','neck','head','clavL','armL','foreL','handL','fingL','clavR','armR','foreR','handR','fingR','thighL','shinL','footL','toeL','thighR','shinR','footR','toeR']
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
FROM = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Spine1', 'neck': 'Neck1', 'head': 'Head'}
NEXT = {}  # bone: (our next joint, captured next joint), for lining limbs up
for s, S in (('L', 'Left'), ('R', 'Right')):
    PARENT |= {'clav' + s: 'chest', 'arm' + s: 'clav' + s, 'fore' + s: 'arm' + s, 'hand' + s: 'fore' + s, 'fing' + s: 'hand' + s, 'thigh' + s: 'hips', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toe' + s: 'foot' + s}
    FROM |= {'clav' + s: S + 'Shoulder', 'arm' + s: S + 'Arm', 'fore' + s: S + 'ForeArm', 'hand' + s: S + 'Hand', 'fing' + s: None, 'thigh' + s: S + 'UpLeg', 'shin' + s: S + 'Leg', 'foot' + s: S + 'Foot', 'toe' + s: S + 'ToeBase'}
    NEXT |= {'arm' + s: ('fore' + s, S + 'ForeArm'), 'fore' + s: ('hand' + s, S + 'Hand'), 'thigh' + s: ('shin' + s, S + 'Leg'), 'shin' + s: ('foot' + s, S + 'Foot'), 'foot' + s: ('toe' + s, S + 'ToeBase')}
