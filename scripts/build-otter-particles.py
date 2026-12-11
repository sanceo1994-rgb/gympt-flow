"""수달 캐릭터 그림을 입자용 자료로 바꾼다.

결과 PNG는 한 픽셀이 입자 하나다. 왼쪽 절반은 색, 오른쪽 절반은 깊이(회색).
실행: python scripts/build-otter-particles.py  (numpy, scipy, pillow 필요)
"""
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

LEFT, TOP, RIGHT, BOTTOM = 190, 60, 850, 735  # 머리부터 재킷 밑단까지
STEP = 2.4  # 원본 몇 픽셀마다 입자 하나를 둘지
MAX_DEPTH = 260.0  # 깊이 255가 뜻하는 원본 픽셀 거리 (particleScene.ts와 같아야 한다)

source = np.asarray(Image.open("src/assets/role-trainer.png").convert("RGBA")).astype(float)
mask = source[..., 3] > 140
yy, xx = np.mgrid[0:1024, 0:1024].astype(float)


def dome(cx, cy, rx, ry, height, power=2.0):
    r = np.abs((xx - cx) / rx) ** power + np.abs((yy - cy) / ry) ** power
    return height * np.sqrt(np.clip(1 - r, 0, 1))


# 몸통과 팔: 윤곽에서 안쪽으로 갈수록 부풀린다
d = np.minimum(distance_transform_edt(mask), 95)
body = gaussian_filter(np.sqrt(d * (190 - d)) * 1.15, 5)
body += dome(515, 600, 190, 230, 45)

# 머리: 타원체 위에 주둥이와 코를 얹는다
head = dome(525, 262, 219, 190, 175, 2.3)
inside = head > 0
head = np.where(inside, head + 40, 0)
head += np.where(inside, dome(518, 325, 92, 62, 24) + dome(520, 290, 36, 24, 18), 0)
depth = np.maximum(body * np.where(inside, 0.4, 1.0), head)

# 클립보드는 몸 앞에 선 판
u = (xx - 740) * 0.966 + (yy - 520) * 0.259
v = -(xx - 740) * 0.259 + (yy - 520) * 0.966
depth = np.where((np.abs(u) < 70) & (yy > 402) & (v > -128) & (v < 108), np.maximum(depth, 150), depth)
depth = np.clip(gaussian_filter(depth, 1.6), 0, MAX_DEPTH)

# 밝은 배경에서 크림색 털이 묻히지 않도록 밝은 부분만 살구색으로 눌러 준다
rgb = source[..., :3] / 255
light = rgb @ np.array([0.299, 0.587, 0.114])
warm = rgb * np.array([0.93, 0.79, 0.70])
amount = np.clip((light - 0.55) / 0.3, 0, 1)[..., None]
rgb = rgb * (1 - amount) + warm * amount

size = (round((RIGHT - LEFT) / STEP), round((BOTTOM - TOP) / STEP))
box = (LEFT, TOP, RIGHT, BOTTOM)


def shrink(channel):
    return np.asarray(Image.fromarray(channel.astype(np.float32)).resize(size, Image.BOX, box=box))


cover = shrink(mask * 1.0)
weight = np.maximum(cover, 1e-3)
color = np.stack([shrink(rgb[..., i] * mask) / weight for i in range(3)], -1)
deep = shrink(depth * mask) / weight / MAX_DEPTH
alpha = (cover > 0.5) * 255.0
left = np.dstack([np.clip(color, 0, 1) * 255, alpha])
right = np.dstack([np.repeat(np.clip(deep, 0, 1)[..., None] * 255, 3, -1), np.full_like(alpha, 255)])
left[alpha == 0] = 0
Image.fromarray(np.hstack([left, right]).round().astype(np.uint8)).save(
    "src/assets/otter-particles.png", optimize=True
)
print(size, int((alpha > 0).sum()), "particles")
