"""Image-derived fallback: Loop_11 has no referencing Unity belt prefab.

Trace the neutral grey road centre from the supplied PNG, retaining the origin
and method separately from the Unity-authored snapshot.
"""
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image

source = Path('D:/UnityProjects/BusLoop/Assets/BusJam/Game/Textures/Car_0307/Loop_11.png')
image = np.array(Image.open(source).convert('RGBA'))
road = ((np.abs(image[:, :, :3].astype(int) - [117, 118, 137]).max(axis=2) < 16)
        & (image[:, :, 3] > 240))
height, width = road.shape
# The hole centre belongs to the transparent island enclosed by the road.
cx, cy = 1050, 970
points = []
for angle in np.linspace(math.pi, 3 * math.pi, 40, endpoint=False):
    samples = []
    for radius in range(20, 620):
        x, y = round(cx + math.cos(angle) * radius), round(cy + math.sin(angle) * radius)
        samples.append(bool(0 <= x < width and 0 <= y < height and road[y, x]))
    flags = np.r_[False, samples, False].astype(np.int8)
    starts = np.flatnonzero(np.diff(flags) == 1) + 20
    ends = np.flatnonzero(np.diff(flags) == -1) + 20
    # Discard the narrow rim/shadow fragments inside the island.
    start, end = next((int(a), int(b)) for a, b in zip(starts, ends) if b - a >= 65)
    # At the queue junction a ray can continue up an arm; keep the ring's
    # measured 170px lane width rather than following that branch.
    radius = start + min(end - start, 170) / 2
    points.append([cx + math.cos(angle) * radius, cy + math.sin(angle) * radius])

queues = [[], []]
for y in range(870, 99, -55):
    segments = []
    flags = np.r_[False, road[y], False].astype(np.int8)
    starts = np.flatnonzero(np.diff(flags) == 1)
    ends = np.flatnonzero(np.diff(flags) == -1)
    segments = [(int(a), int(b)) for a, b in zip(starts, ends) if b - a > 80]
    if len(segments) < 2:
        continue
    for index, segment in enumerate([segments[0], segments[-1]]):
        queues[index].append([(segment[0] + segment[1]) / 2, y])

def normalize(path):
    # Loop_11's Unity meta rect is y=57, h=1243 in bottom-left coordinates.
    return [[round(x / width, 8), round((height - y - 57) / 1243, 8)] for x, y in path]

output = {'textureFile': 'Loop_11.png', 'sourcePrefab': None,
          'pathSource': 'image-derived road centre; no referencing Unity prefab',
          'roles': [{'kind': 'conveyor', 'index': -1, 'capacity': 40,
                     'exitStart': 0.65, 'exitEnd': 0.8, 'splineType': 'CatmullRom',
                     'points': normalize(points)}]
          + [{'kind': 'queue', 'index': i, 'capacity': 40, 'points': normalize(q)}
             for i, q in enumerate(queues)]}
Path('artifacts/loop11-image-path.json').write_text(json.dumps(output, indent=2) + '\n', encoding='utf8')
