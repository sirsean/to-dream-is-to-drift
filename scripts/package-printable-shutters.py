"""Package the current printable mask, retaining the native printer projects."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_STORED, ZIP_DEFLATED
import hashlib
import json

root = Path(__file__).resolve().parents[1]
source = root.parent / 'printing/shutters'
output = root / 'sources/shutters/shutters-printable-v03-3mf.zip'
projects = []
for number in [1, 2, 3, 6, 7, 8, 9, 10, 12]:
    path, = (source / 'black-field-v02/AD5X-projects').glob(f'{number:02d}-*.3mf')
    folder = 'mask' if number in [1, 2, 3, 6, 7, 8] else 'options-and-fit-tests'
    projects.append((path, f'{folder}/{path.name}'))
projects += [(path, 'replacement-eyes/' + path.name)
             for path in sorted((source / 'replacement-eyes-v03').glob('*.3mf'))]
assert len(projects) == 12

readme = '''SHUTTERS / PRINTABLE MASK V03

Black shell field, gray eye and cheek panels, white details, red highlights.
The website render uses the assembled v03 design from the same Blender source.

CONTENTS
mask/: upper and lower shells, handle, mouth grille, and two alignment keys.
replacement-eyes/: the current support-free eye pair and individual reprints.
options-and-fit-tests/: open-eye alternative, open fit frame, pin-clearance test.
PRINT_AND_FIT.txt: current eye orientation, fitting, and gluing instructions.

START HERE
Open each 3MF as a project to retain its Flashforge AD5X 0.4 mm profile.
Use millimeters and 100% scale. Confirm filament slots against loaded spools:
1 gray, 2 black, 3 white, 4 red. The replacement eyes use black PLA only.
Print the fit frame and test the eye pair before printing the complete mask.

The current eye pair must print flat-face-down, supports OFF and brim OFF.
The individual LEFT and RIGHT files are reprint options; the PAIR contains both.
Use the six files in mask/ with these replacement eyes for the complete mask.
The open-eye project is an alternative, not an additional required piece.

This is a fitted prototype, not a universal-size mask. Check fit, visibility,
nose clearance, support removal, and joints on the actual print. CAD and slicer
checks do not establish comfort or joint strength. The shell projects were
slice-checked in Flash Studio; the replacement eye pair was checked with zero
supports. No G-code is included, and no printer job is sent by these files.

The superseded v02 eye files 04/05 and the earlier integrated dense visibility
frame are excluded. Its shutters broke during support removal; the v03 separate
eyes replace that design. Existing source archives are preserved in the project.

Design: Fringe Shutters wearable adaptation. Package revision: v03.
Native 3MF project bytes are preserved exactly; see FILES.json for checksums.
'''
records = []
output.parent.mkdir(parents=True, exist_ok=True)
with ZipFile(output, 'w') as archive:
    def add(name, data, stored=False):
        entry = ZipInfo(name, (2026, 10, 25, 0, 0, 0))
        entry.compress_type = ZIP_STORED if stored else ZIP_DEFLATED
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, data)

    for path, name in projects:
        data = path.read_bytes()
        with ZipFile(path) as project:
            assert project.testzip() is None, str(path)
            assert any(n.endswith('.model') for n in project.namelist()), str(path)
        records.append({'path': name, 'source': str(path.relative_to(root.parent)),
                        'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
        add(name, data, stored=True)
    add('README.txt', readme.encode())
    add('PRINT_AND_FIT.txt', (source / 'replacement-eyes-v03/PRINT_AND_FIT.txt').read_bytes())
    add('FILES.json', json.dumps(records, indent=2).encode())
with ZipFile(output) as archive:
    assert archive.testzip() is None
(root / 'review/shutters/print-package.json').write_text(json.dumps({
    'revision': 'v03', 'output': str(output.relative_to(root)), 'projects': records,
    'bytes': output.stat().st_size, 'sha256': hashlib.sha256(output.read_bytes()).hexdigest(),
    'excludedSupersededProjects': ['04-eye-shutter-1-AD5X.3mf', '05-eye-shutter-2-AD5X.3mf',
                                   '11-dense-visibility-frame-AD5X.3mf']
}, indent=2))
print(f'Packaged {len(projects)} unchanged native 3MF projects ({output.stat().st_size / 2**20:.1f} MiB).')
