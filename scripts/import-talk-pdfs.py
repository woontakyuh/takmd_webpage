#!/usr/bin/env python3
"""Render meeting PDFs into page images and thumbnails for the public slide reader."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

# "excluded" uses original PDF numbers. "pages" uses the renumbered public reader.
PROTECTED_DECKS = {
    '33a908af25b980849210fec32e7391fd': {
        'source_sha256': 'edd3701691c475c37ad6638ce6f67d6ba430bae1979c8e5e4d8994eea4c279d5',
        'public_digest': '1b419e9869a0',
        'pages': {12},
    },
    '18f908af25b980fdbc6dfa5830dc13bc': {
        'source_sha256': 'e7de0f6b81f156261f1c2c641fd3ae40a5866d5b6d61c38221de935709bfa845',
        'public_digest': 'c87886495e28',
        'pages': {14},
    },
    '1ec908af25b98051904fe502642a6389': {
        'source_sha256': '313990b9def69ac778fc623ed1646737c74696957d8bf836661c8b53eef57d92',
        'public_digest': '4bf88662fdae',
        'pages': {11},
    },
    '255908af25b9803990dac9fda2be6d71': {
        'source_sha256': '8927fcab2f5ad7e3a928a890516d7bee0189f75fcc8454b69eac83e1e9b63333',
        'public_digest': '73a8e9157c27',
        'pages': {21},
    },
    '375908af25b9809bace8c400da57f817': {
        'source_sha256': '33cf07e56651b0347a22404faa75c3d10aa921bbffb96d04f46cc29f196f361c',
        'public_digest': '4cacc0225e1b',
        'pages': {14, 22},
    },
    '37b908af25b980e2bcaaf32b9487ba87': {
        'source_sha256': '471d2cc108d899a913d5d08deeb3272fc9d74293fa713fa1f8e2c1802dc1c072',
        'public_digest': '20a38f2b3f9d',
        'pages': {5, 11},
    },
    '401908af25b9812e9e26f64d62fa45df': {
        'source_sha256': 'facacc83d769096fdd4cd427509280b84998385d42e7541747724c8d23afa93b',
        'public_digest': '51c3493b93a9',
        'pages': {5, 8, 9, 10, 11, 14, 16},
        'excluded': {16},
    },
    '3d1908af25b981118be9c8e11ae1851f': {
        'source_sha256': '32eecec77f6fcccd50797a2175fe232440f6148805d6e4def99268fc0343dff8',
        'public_digest': '6b38faeaf96d',
        'pages': {8, 12, 13, 14, 15, 19, 20},
    },
    '3c7908af25b9818aaa7bf4d0178103cd': {
        'source_sha256': '64489d3ef5bbd566e1a79e238b157c6122fa483a55eebe721b532a55190feca5',
        'public_digest': '162597a86835',
        'pages': {90},
    },
    '3d3908af25b981d69c30c5f757620bd6': {
        'source_sha256': '79cd80cdb0b244e73cc7c463f0bcbc5fc02835ff88464a2a664017973806a0d1',
        'public_digest': '20e05befe396',
        'pages': {18},
        'excluded': {3, 4, 7},
    },
    '3d3908af25b981339107f10f65b0e4e5': {
        'source_sha256': '2c52adcf00da0ee3eb6f5eb3168e4c0522ba7b71f75b76c775623eeea6531f9f',
        'public_digest': '22b2896a0d71',
        'pages': {8, 11, 20, 69},
    },
    '98c8dae0d19747b7b73236ee82850497': {
        'source_sha256': 'c54cc23c70e35d382efe5344b9fc5ac54c0daad3646a852ab5250278ea900567',
        'public_digest': 'd138a3995426',
        'pages': {5, 6, 7, 21, 25},
    },
    '3d3908af25b9817ca18ef15eb9cadba9': {
        'source_sha256': 'a627fd0df460f210e5362461705c6baa6073a3bad8c979ba4e12f76dfa4863c8',
        'public_digest': '6b8eec072a27',
        'pages': {2, 3, 4, 5, 7, 8, 9, 10},
        'excluded': {2, 4, 10},
    },
    '1c7908af25b9803da586eb0303433cdf': {
        'source_sha256': '1292acdb8cc386989a2542598e578ee9c7bfa02e9fb24bcad00a3c5ebb797ce9',
        'public_digest': '16a7e3e0172f',
        'pages': {4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15},
        'excluded': {2, 9, 12, 13, 14, 18, 20, 22, 23},
    },
    '102908af25b9804697f7efecc8d30705': {
        'source_sha256': 'c5a13206525d915353f0e506894410cba9650a049cbc996e836e115501961c19',
        'public_digest': 'ae150546600e',
        'pages': {10, 15, 35, 45, 47, 48},
        'excluded': {18},
    },
    '102908af25b980889c8ec4de9cba0ff1': {
        'source_sha256': 'ab6ebf6a94b0a102095559830b8cacd3654d062f0da6b3ac0e5a82650a4dbd7e',
        'public_digest': '3f70c98dd7cf',
        'pages': {3, 5, 24, 29, 31, 37, 38},
        'excluded': {25, 38},
    },
    '11f908af25b98034891bf2e5fb7a03eb': {
        'source_sha256': '4188f65e105a7557d5e5373f69ff7568fabcb58e935b8a7a8e91c849f16aac02',
        'public_digest': '5984d73964f7',
        'pages': {2},
        'excluded': {26, 27, 28},
    },
    '102908af25b980f28aebc180ff17fce2': {
        'source_sha256': '2a5b775a8f48f8cec32579d16532d718e567a5a4169f4642ab8b40a6baed6fff',
        'public_digest': '6b44351eef16',
        'pages': {2, 4, 10, 11},
        'excluded': {10},
    },
    'f111de50f02041d3a12562e16564aec7': {
        'source_sha256': 'c301c40982dab1574613a801f0e5994dac2eaee0434c2d856ffb279e7c435f8f',
        'public_digest': '1428dfc68834',
        'pages': {11, 19, 46, 47, 48},
        'excluded': {12, 13, 35},
    },
    '103908af25b980799418f7a1823be5ca': {
        'source_sha256': '3850446b54a86cb3f8c09ec27d4aac38eb8e2a7e925e8a304562729f4635f766',
        'public_digest': '65e34f0f9a4e',
        'pages': {14, 23, 26, 67, 69},
        'excluded': {35, 60, 61, 68},
    },
    '30a187e7899343bb8d82a4dbca123a0f': {
        'source_sha256': '10e4bba59eaaee86ba7be6b684d16a064ada8e4f4476863b014b890c8b89cd69',
        'public_digest': 'a3d9475321b4',
        'pages': {4, 6, 18, 47, 48},
        'excluded': {33},
    },
    '27430d4ec2244f40be22306f22496cc7': {
        'source_sha256': 'fe1f0f318e1979b8d86b4270300d0097b905555cd06a1e9352320e144ebee1a3',
        'public_digest': '3e9e1f4e77db',
        'pages': {2},
        'excluded': {11, 15},
    },
    '7ea88ad92b0a4c14b79756209200ee77': {
        'source_sha256': '7f988a8f8e3938898ad8d571a03fa925819d0acd0907b7d4e8cfba6d7869281a',
        'public_digest': '2ce16a2f314c',
        'pages': {2, 3, 14, 16, 17, 42},
        'excluded': {43},
    },
    '351ef2aeb87643f29560ad6c85b2ee73': {
        'source_sha256': '09fade5bc4368f6d596c6cfb69765b5c4e9d6d0551d43f01d0b60c58397083e3',
        'public_digest': '124853401673',
        'pages': {9},
    },
    'dc090fa45c914d6d8ce17b7da6ae65fb': {
        'source_sha256': 'f4b1fee6af7ec94a66e5a0ea197dc5855ead42a3393c161f66550f59415ab43b',
        'public_digest': 'd53fa6ccb6db',
        'pages': {10},
    },
    'ed8f7a1c23f14c3b92c4fa6233b6bf5a': {
        'source_sha256': '5eb67966da8a028ae2139bc1bfd4aaa23429f8a1bdf8389e37b65a8261977705',
        'public_digest': '61fe40128978',
        'pages': {2},
    },
    'e1936819e8bb45dcb6e208b3234fa86a': {
        'source_sha256': 'a69c8d894414d246d3984baeeba743ca3d995a37ba3d6b6bf3e70b767243a6d8',
        'public_digest': 'c54ec3619b0f',
        'pages': {3, 40, 41, 42, 43, 44, 45, 46, 48},
    },
    '6db71765822740afb41919396b988343': {
        'source_sha256': '8831ab823ad301bc6ec1c60dd58390cbd772726ec2ddd84a915585e2649ee3dc',
        'public_digest': '8ace651f3640',
        'pages': {2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20},
        'excluded': {2, 3},
    },
}


def match_presentation(pdf, source, presentations):
    metadata = pdf.parent / 'presentation.json'
    if metadata.exists():
        selected_id = json.loads(metadata.read_text())['id'].replace('-', '')
        matches = [p for p in presentations if p['id'].replace('-', '') == selected_id]
    else:
        date = re.search(r'\d{4}-\d{2}-\d{2}', str(pdf.relative_to(source)))
        matches = [p for p in presentations if date and p['date'] == date.group()]
    if len(matches) != 1:
        raise ValueError(f'{pdf.name}: expected one meeting match, found {len(matches)}. '
                         'Use a YYYY-MM-DD folder; for shared dates add presentation.json with the exact meeting id.')
    return matches[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', required=True, type=Path, help='Folder containing the meeting PDF folders')
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--dry-run', action='store_true', help='Check meeting matches without rendering or changing data')
    parser.add_argument('--filename-prefix', default='', help='Case-sensitive literal filename prefix, e.g. TVPDF_; omitted selects all PDFs')
    args = parser.parse_args()
    source, repo = args.source.resolve(), args.repo.resolve()
    if not source.is_dir():
        parser.error(f'Source folder does not exist: {source}')
    presentations = json.loads((repo / 'src/data/presentations.json').read_text())['presentations']
    jobs = []
    matched = set()
    for pdf in sorted(source.rglob('*')):
        if not pdf.is_file() or pdf.suffix.lower() != '.pdf':
            continue
        if not pdf.name.startswith(args.filename_prefix):
            continue
        presentation = match_presentation(pdf, source, presentations)
        if presentation['id'] in matched:
            raise ValueError(f"Multiple PDFs match {presentation['date']} / {presentation['name']}; keep one public deck per meeting.")
        matched.add(presentation['id'])
        jobs.append((pdf, presentation))
    if not jobs:
        print('No PDFs yet. Add one PDF per dated meeting folder; existing slide data is unchanged.')
        return
    for pdf, meeting in jobs:
        print(f"{pdf.name} -> {meeting['date']} / {meeting['name']}")
    if args.dry_run:
        print(f'Validated {len(jobs)} meeting PDF(s); no files changed.')
        return
    if not shutil.which('pdftoppm') or not shutil.which('pdfinfo'):
        parser.error('Poppler is required: install pdftoppm and pdfinfo before importing.')
    media_path = repo / 'src/data/studio-talk-media.json'
    media = json.loads(media_path.read_text())
    replacements = {}
    for pdf, meeting in jobs:
        info = subprocess.run(['pdfinfo', str(pdf)], text=True, capture_output=True, check=True).stdout
        page_match = re.search(r'^Pages:\s+(\d+)', info, re.M)
        if not page_match:
            raise ValueError(f'Could not determine page count: {pdf.name}')
        source_count = int(page_match.group(1))
        source_sha256 = hashlib.sha256(pdf.read_bytes()).hexdigest()
        protected = PROTECTED_DECKS.get(meeting['id'])
        if protected and source_sha256 != protected['source_sha256']:
            raise ValueError(f"{meeting['name']}: source changed for a deck with audited redactions. "
                             'Reapply and review the protected-page redactions before importing.')
        excluded = set(protected.get('excluded', [])) if protected else set()
        count = source_count - len(excluded)
        digest = str(protected['public_digest']) if protected else source_sha256[:12]
        relative = Path('studio/talks/full') / meeting['id'] / digest
        destination = repo / 'public' / relative
        existing = next((item for item in media if item['id'] == meeting['id']), None)
        protected_pages: set[int] = {int(page) for page in protected['pages']} if protected else set()
        approved_slides = existing['slides'] if existing and existing.get('kind') == 'full' else []
        if protected:
            if not existing or existing.get('kind') != 'full' or len(existing['slides']) != count:
                raise ValueError(f"{meeting['name']}: the approved redacted deck is missing or its page count changed. "
                                 'Restore or review the protected public pages before importing.')
            for page_number in protected_pages:
                slide = approved_slides[page_number - 1]
                page = repo / 'public' / slide['src'].lstrip('/')
                thumb = repo / 'public' / slide.get('thumbnail', '').lstrip('/')
                if (page != destination / f'page-{page_number:04d}.webp'
                        or thumb != destination / f'thumb-{page_number:04d}.webp'
                        or not page.is_file() or not thumb.is_file() or page.with_suffix('.hd.webp').exists()):
                    raise ValueError(f"{meeting['name']}: protected page {page_number} must retain its approved "
                                     'standard image and thumbnail with no HD derivative. Review required.')
        if existing and existing.get('kind') == 'full' and len(existing['slides']) == count and all(
            slide['src'].startswith('/' + relative.as_posix() + '/')
            and (repo / 'public' / slide['src'].lstrip('/')).is_file()
            and (repo / 'public' / slide.get('thumbnail', '').lstrip('/')).is_file()
            and ((index + 1 in protected_pages and not (repo / 'public' / slide['src'].lstrip('/')).with_suffix('.hd.webp').exists())
                 or (index + 1 not in protected_pages and (repo / 'public' / slide['src'].lstrip('/')).with_suffix('.hd.webp').is_file()))
            for index, slide in enumerate(existing['slides'])
        ):
            print(f"Unchanged: {meeting['name']} ({count} pages)")
            continue
        slides = []
        with tempfile.TemporaryDirectory(prefix='takmd-slides-') as temporary:
            rendered = Path(temporary)
            subprocess.run(['pdftoppm', '-scale-to', '3840', '-png', str(pdf), str(rendered / 'page')], check=True, capture_output=True)
            pages = sorted(rendered.glob('page-*.png'), key=lambda p: int(p.stem.rsplit('-', 1)[1]))
            if len(pages) != source_count:
                raise ValueError(f'{pdf.name}: expected {source_count} rendered pages, got {len(pages)}')
            pages = [page for original, page in enumerate(pages, 1) if original not in excluded]
            if len(pages) != count:
                raise ValueError(f'{pdf.name}: excluded pages do not match the reviewed source')
            destination.mkdir(parents=True, exist_ok=True)
            for index, page in enumerate(pages, 1):
                if index in protected_pages:
                    slides.append(approved_slides[index - 1])
                    continue
                filename, hdname, thumbname = f'page-{index:04d}.webp', f'page-{index:04d}.hd.webp', f'thumb-{index:04d}.webp'
                with Image.open(page) as image:
                    image = image.convert('RGB')
                    image.save(destination / hdname, 'WEBP', quality=88, method=6)
                    image.thumbnail((1920, 1920), Image.Resampling.LANCZOS)
                    image.save(destination / filename, 'WEBP', quality=88, method=6)
                    width, height = image.size
                    image.thumbnail((320, 320), Image.Resampling.LANCZOS)
                    image.save(destination / thumbname, 'WEBP', quality=76, method=6)
                slides.append({'src': '/' + (relative / filename).as_posix(),
                               'thumbnail': '/' + (relative / thumbname).as_posix(),
                               'caption': f"{meeting['name']} - Slide {index}", 'width': width, 'height': height})
        replacements[meeting['id']] = {'id': meeting['id'], 'kind': 'full', 'slides': slides}
        print(f"Rendered {count} pages: {meeting['name']}")
    merged = [replacements.pop(item['id'], item) for item in media]
    merged.extend(replacements.values())
    temporary_manifest = media_path.with_suffix('.json.tmp')
    temporary_manifest.write_text(json.dumps(merged, ensure_ascii=False, indent=2) + '\n')
    temporary_manifest.replace(media_path)
    print(f'Imported {len(jobs)} complete presentation(s). Original PDFs remain in the source folder.')


if __name__ == '__main__':
    main()
