import datetime
import json
import os
import re
import shutil
from pathlib import Path
from PIL import Image, ImageOps, ExifTags

ROOT = Path(__file__).resolve().parent.parent
INBOX_DIR = ROOT / 'фото'
OUT_DIR = ROOT / 'img' / 'gallery'
MANIFEST_PATH = ROOT / 'фото_манифест.js'

IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.bmp'}
LG_MAX = 1600
SM_MAX = 900
LG_QUALITY = 84
SM_QUALITY = 78

TAG_MAP = {v: k for k, v in ExifTags.TAGS.items()}


def parse_exif_dt(img):
    try:
        exif = img.getexif()
        if not exif:
            return None
        for tag_name in ('DateTimeOriginal', 'DateTimeDigitized', 'DateTime'):
            tag_id = TAG_MAP.get(tag_name)
            if tag_id and tag_id in exif:
                val = str(exif[tag_id]).strip()
                m = re.match(r'^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})', val)
                if m:
                    return datetime.datetime(*map(int, m.groups()))
        exif_ifd = exif.get_ifd(0x8769)
        if exif_ifd:
            for tag_name in ('DateTimeOriginal', 'DateTimeDigitized'):
                tag_id = TAG_MAP.get(tag_name)
                if tag_id and tag_id in exif_ifd:
                    val = str(exif_ifd[tag_id]).strip()
                    m = re.match(r'^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})', val)
                    if m:
                        return datetime.datetime(*map(int, m.groups()))
    except Exception:
        pass
    return None


def parse_exif_credit(img):
    try:
        exif = img.getexif()
        if not exif:
            return ''
        a = str(exif.get(TAG_MAP.get('Artist', 0x013B), '')).strip()
        c = str(exif.get(TAG_MAP.get('Copyright', 0x8298), '')).strip()
        return ' • '.join(dict.fromkeys(x for x in (a, c) if x and x.lower() != 'none'))
    except Exception:
        return ''

def load_credits(folder):
    res = {}
    cf = folder / 'credits.txt'
    if cf.exists():
        for line in cf.read_text(encoding='utf-8').splitlines():
            if '|' in line and not line.lstrip().startswith('#'):
                k, v = line.split('|', 1)
                res[k.strip()] = v.strip()
    return res

def parse_filename_dt(name):
    patterns = [
        r'(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[-_T\s]+(\d{2})[-_.]?(\d{2})[-_.]?(\d{2})',
        r'(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[-_T\s]+(\d{2})[-_.]?(\d{2})',
        r'(20\d{2})[-_.](\d{2})[-_.](\d{2})',
    ]
    for pat in patterns:
        m = re.search(pat, name)
        if m:
            nums = [int(x) for x in m.groups()]
            try:
                if len(nums) == 6:
                    return datetime.datetime(*nums)
                if len(nums) == 5:
                    return datetime.datetime(nums[0], nums[1], nums[2], nums[3], nums[4], 0)
                if len(nums) == 3:
                    return datetime.datetime(nums[0], nums[1], nums[2], 12, 0, 0)
            except ValueError:
                continue
    return None


def slug_from_folder(folder_name):
    m = re.match(r'^(\d{4}-\d{2}-\d{2}(?:-\d+)?)', folder_name.strip())
    if m:
        return m.group(1)
    clean = re.sub(r'[^a-zA-Z0-9а-яА-ЯёЁ_-]+', '_', folder_name.strip()).strip('_')
    return clean or 'show'


def fallback_dt_from_slug(slug):
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', slug)
    if m:
        return datetime.datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)), 12, 0, 0)
    return datetime.datetime(2027, 1, 1, 12, 0, 0)


def resize_and_save(img, max_side, dest, quality):
    copy = img.copy()
    copy.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    copy.save(dest, format='JPEG', quality=quality, optimize=True, progressive=True)


def process_folder(inbox_sub):
    slug = slug_from_folder(inbox_sub.name)
    new_files = sorted([
        p for p in inbox_sub.iterdir()
        if p.is_file() and not p.name.startswith('.') and p.suffix.lower() in IMAGE_EXTS
    ])

    lg_dir = OUT_DIR / slug / 'lg'
    sm_dir = OUT_DIR / slug / 'sm'
    existing_lg = sorted([p for p in lg_dir.glob('*.jpg')]) if lg_dir.exists() else []

    if not new_files and not existing_lg:
        return slug, []

    if not new_files and existing_lg:
        return slug, [p.name for p in existing_lg]

    items = []
    tmp_dir = OUT_DIR / slug / '_tmp'
    if tmp_dir.exists():
        shutil.rmtree(tmp_dir)
    (tmp_dir / 'lg').mkdir(parents=True, exist_ok=True)
    (tmp_dir / 'sm').mkdir(parents=True, exist_ok=True)

    for idx, old_lg in enumerate(existing_lg):
        dt = parse_filename_dt(old_lg.name) or fallback_dt_from_slug(slug)
        old_sm = sm_dir / old_lg.name
        tmp_lg = tmp_dir / 'lg' / f'old_{idx:04d}.jpg'
        tmp_sm = tmp_dir / 'sm' / f'old_{idx:04d}.jpg'
        shutil.copy2(old_lg, tmp_lg)
        if old_sm.exists():
            shutil.copy2(old_sm, tmp_sm)
        else:
            with Image.open(old_lg) as im:
                resize_and_save(im.convert('RGB'), SM_MAX, tmp_sm, SM_QUALITY)
        items.append((dt, old_lg.name, tmp_lg, tmp_sm))

    for idx, src in enumerate(new_files):
        try:
            with Image.open(src) as raw:
                dt = parse_exif_dt(raw) or parse_filename_dt(src.name) or fallback_dt_from_slug(slug)
                fixed = ImageOps.exif_transpose(raw)
                if fixed.mode in ('RGBA', 'LA', 'P'):
                    bg = Image.new('RGB', fixed.size, (20, 12, 9))
                    alpha = fixed.convert('RGBA')
                    bg.paste(alpha, mask=alpha.split()[3])
                    rgb = bg
                else:
                    rgb = fixed.convert('RGB')
                tmp_lg = tmp_dir / 'lg' / f'new_{idx:04d}.jpg'
                tmp_sm = tmp_dir / 'sm' / f'new_{idx:04d}.jpg'
                resize_and_save(rgb, LG_MAX, tmp_lg, LG_QUALITY)
                resize_and_save(rgb, SM_MAX, tmp_sm, SM_QUALITY)
                items.append((dt, src.name, tmp_lg, tmp_sm))
        except Exception as exc:
            print(f'[WARN] Пропущен файл {src}: {exc}')

    items.sort(key=lambda x: (x[0], x[1]))

    if lg_dir.exists():
        shutil.rmtree(lg_dir)
    if sm_dir.exists():
        shutil.rmtree(sm_dir)
    lg_dir.mkdir(parents=True, exist_ok=True)
    sm_dir.mkdir(parents=True, exist_ok=True)

    final_names = []
    for num, (dt, _, t_lg, t_sm) in enumerate(items, start=1):
        stamp = dt.strftime('%Y-%m-%d_%H-%M')
        fname = f'{num:02d}_{stamp}.jpg'
        shutil.move(str(t_lg), str(lg_dir / fname))
        shutil.move(str(t_sm), str(sm_dir / fname))
        final_names.append(fname)

    shutil.rmtree(tmp_dir, ignore_errors=True)

    for src in new_files:
        try:
            src.unlink()
        except Exception as exc:
            print(f'[WARN] Не удалось удалить исходник {src}: {exc}')

    return slug, final_names


def main():
    os.chdir(ROOT)
    INBOX_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    manifest = {}
    for sub in sorted(INBOX_DIR.iterdir()):
        if sub.is_dir() and not sub.name.startswith('.'):
            slug, files = process_folder(sub)
            if files:
                manifest[slug] = files

    for gdir in sorted(OUT_DIR.iterdir()):
        if gdir.is_dir() and gdir.name not in manifest:
            lg_files = sorted([p.name for p in (gdir / 'lg').glob('*.jpg')])
            if lg_files:
                manifest[gdir.name] = lg_files

    creds = {}
    for gdir in sorted(OUT_DIR.iterdir()):
        cf = gdir / 'credits.json'
        if gdir.is_dir() and cf.exists():
            creds[gdir.name] = json.loads(cf.read_text(encoding='utf-8'))
    js_body = (
        '// Автоматически обновляется роботом при загрузке снимков в папку фото/\n'
        'window.ФОТО_ГАЛЕРЕЯ = ' + json.dumps(manifest, ensure_ascii=False, indent=2) + ';\n'
        'window.ФОТО_ЛИЦЕНЗИИ = ' + json.dumps(creds, ensure_ascii=False, indent=2) + ';\n'
    )
    MANIFEST_PATH.write_text(js_body, encoding='utf-8')
    print(f'[OK] Манифест обновлён: {len(manifest)} показов с фото.')


if __name__ == '__main__':
    main()
