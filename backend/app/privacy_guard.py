import io

import cv2
import numpy as np
from PIL import Image


def _blur_region(frame: np.ndarray, x: int, y: int, width: int, height: int) -> None:
    if width <= 0 or height <= 0:
        return
    region = frame[y:y + height, x:x + width]
    if region.size == 0:
        return
    frame[y:y + height, x:x + width] = cv2.GaussianBlur(region, (51, 51), 30)


def blur_privacy_regions(image_bytes: bytes) -> tuple[bytes, str]:
    with Image.open(io.BytesIO(image_bytes)) as source:
        source.load()
        rgb = np.asarray(source.convert("RGB"))
    frame = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)

    face_cascade = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    for x, y, width, height in face_cascade.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(24, 24)):
        _blur_region(frame, x, y, width, height)

    # Conservative rectangular-contrast heuristic for vehicle plates.
    plate_candidates = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_russian_plate_number.xml")
    if not plate_candidates.empty():
        for x, y, width, height in plate_candidates.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=4, minSize=(35, 12)):
            _blur_region(frame, x, y, width, height)

    cleaned = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    output = io.BytesIO()
    Image.fromarray(cleaned).save(output, format="JPEG", quality=82, optimize=True)
    return output.getvalue(), "image/jpeg"
