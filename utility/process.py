# File: process.py
# Description: Generate a binary mask with a white ellipse on black background
# Author: Denis Kurka
# Year: 2025
# License: CC0

import cv2
import numpy as np

def generate_mask(image_path, ellipse_path, output_path):
    """
    Generate a black mask (same resolution as image_path) with a white ellipse
    defined by ellipse_path and save to output_path.
    """
    # 1. Read the labeled image to get dimensions
    img = cv2.imread(image_path)
    if img is None:
        raise FileNotFoundError(f"Could not read image at {image_path}")
    height, width = img.shape[:2]

    # 2. Parse the ellipse properties from the text file
    ellipse_data = {}
    with open(ellipse_path, "r") as f:
        for line in f:
            # Each line should look like "x: 316" -> split at ':'
            key, val = line.split(":")
            ellipse_data[key.strip()] = float(val.strip())

    x = ellipse_data["x"]
    y = ellipse_data["y"]
    rx = ellipse_data["rx"]
    ry = ellipse_data["ry"]
    rotation = ellipse_data["rotation"]  # degrees

    # 3. Create a black background
    #    Use a single channel (grayscale) or 3-channel (BGR) - up to you
    mask = np.zeros((height, width), dtype=np.uint8)

    # 4. Draw a white ellipse on this black background
    #    OpenCV's ellipse args:
    #      center=(int(x),int(y))
    #      axes=(int(rx), int(ry))
    #      angle=rotation (in degrees)
    #      startAngle=0, endAngle=360
    #      color=(255) for white
    #      thickness=-1 to fill the ellipse
    cv2.ellipse(
        mask,
        center=(int(x), int(y)),
        axes=(int(rx), int(ry)),
        angle=rotation,
        startAngle=0,
        endAngle=360,
        color=(255),
        thickness=-1
    )

    # 5. Save the mask image
    cv2.imwrite(output_path, mask)
    print(f"Mask saved to {output_path}")


if __name__ == "__main__":
    # Example usage:
    labeled_image_path = "../results/d/11-labeled.BMP"
    ellipse_info_path  = "../results/d/11-labeled.txt"
    mask_output_path   = "../results/d/11-mask.png"

    generate_mask(labeled_image_path, ellipse_info_path, mask_output_path)
