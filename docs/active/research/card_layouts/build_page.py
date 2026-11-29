# python -X utf8 build_page.py: stacks the comparison pictures into page.png, 1:1, in reading order.
from PIL import Image
ORDER = ['page_head', 'today_all', 'today_five', 'proposal_A', 'proposal_B', 'proposal_C', 'bg_scene', 'bg_strip', 'bg_bands', 'standins']
ims = [Image.open(f'{n}.png').convert('RGB') for n in ORDER]
W = max(i.width for i in ims)
RULE = 6
H = sum(i.height for i in ims) + RULE * (len(ims) - 1)
page = Image.new('RGB', (W, H), (20, 17, 14))
y = 0
for k, im in enumerate(ims):
    page.paste(im, (0, y))
    y += im.height
    if k < len(ims) - 1:
        page.paste((60, 52, 44), (0, y, W, y + RULE))
        y += RULE
page.save('page.png', optimize=True)
print(page.size)
