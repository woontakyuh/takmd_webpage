import { useEffect, useMemo } from 'react';
import { useLoader, useThree } from '@react-three/fiber';
import { CanvasTexture, ImageLoader, SRGBColorSpace } from 'three';
import { academicInterests, activities, profileImage } from '../../../data/cv';
import { PALETTE } from './config';
import { usePhone, useRenderTier } from './Device';
import { whenMotionIdle } from './motionIdle';

type Surface = {
  readonly image: string | null;
  readonly title: string;
  readonly eyebrow: string;
  readonly detail: string;
  readonly dark?: boolean;
};

function wrapped(context: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, leading: number, limit: number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (context.measureText(next).width > width && line) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  lines.slice(0, limit).forEach((value, index) => context.fillText(value, x, y + index * leading, width));
}

export function useDocumentTexture({ image, title, eyebrow, detail, dark = false }: Surface) {
  const invalidate = useThree(state => state.invalidate);
  const low = useRenderTier() === 'low';
  const anisotropy = useThree(state => Math.max(1, Math.min(low ? 4 : 16, state.gl.capabilities.getMaxAnisotropy())));
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    const width = dark ? 1600 : 850;
    const height = dark ? 900 : 1200;
    // The low-tier paper surface never covers the 1,275 × 1,800 source canvas.
    const scale = low ? (dark ? .5 : .85) : dark ? 1 : 1.5;
    canvas.width = width * scale;
    canvas.height = height * scale;
    const context = canvas.getContext('2d');
    if (context) {
      context.scale(scale, scale);
      context.fillStyle = dark ? PALETTE.board : PALETTE.paperLight;
      context.fillRect(0, 0, width, height);
      context.textBaseline = 'top';
      context.fillStyle = dark ? PALETTE.tealLight : PALETTE.clay;
      context.fillRect(70, 80, 80, 5);
      context.font = '24px Arial';
      context.fillText(eyebrow, 70, 130, width - 140);
      context.fillStyle = dark ? PALETTE.paperLight : PALETTE.ink;
      context.font = dark ? '56px Georgia' : '46px Georgia';
      wrapped(context, title, 70, 230, width - 140, dark ? 76 : 66, 7);
      context.font = '26px Arial';
      wrapped(context, detail, 70, height - 210, width - 140, 38, 4);
    }
    const result = new CanvasTexture(canvas);
    result.colorSpace = SRGBColorSpace;
    result.anisotropy = dark ? Math.min(4, anisotropy) : anisotropy;
    return result;
  }, [title, eyebrow, detail, dark, anisotropy, low]);
  useEffect(() => {
    if (!image) return;
    const source = new Image();
    source.decoding = 'async';
    const draw = () => {
      const canvas: unknown = texture.image;
      if (!(canvas instanceof HTMLCanvasElement)) return;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.resetTransform();
      context.imageSmoothingQuality = 'high';
      context.fillStyle = dark ? PALETTE.board : PALETTE.paperLight;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.width / source.naturalWidth, canvas.height / source.naturalHeight);
      const width = source.naturalWidth * scale;
      const height = source.naturalHeight * scale;
      context.drawImage(source, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      texture.needsUpdate = true; invalidate();
    };
    const cancelLoad = whenMotionIdle(() => { source.src = image; });
    let cancelDraw: (() => void) | undefined;
    source.onload = () => { cancelDraw = whenMotionIdle(draw); };
    return () => { cancelLoad(); cancelDraw?.(); source.onload = null; };
  }, [texture, image, dark, invalidate]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function useWorkstationTexture() {
  const phone = usePhone();
  const portrait = useLoader(ImageLoader, profileImage);
  const anisotropy = useThree(state => Math.max(1, Math.min(16, state.gl.capabilities.getMaxAnisotropy())));
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = phone ? 1024 : 2560;
    canvas.height = canvas.width * 9 / 16;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create CV canvas');
    if (phone) {
      context.fillStyle = PALETTE.paperLight;
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = PALETTE.teal;
      context.font = 'italic bold 54px Georgia';
      context.fillText('Curriculum Vitae', 48, 126);
      context.fillStyle = PALETTE.ink;
      context.font = 'bold 74px Georgia';
      context.fillText('Woon Tak Yuh', 46, 242);
      context.font = '52px Arial';
      context.fillText('Neurosurgeon', 48, 324);
      context.fillStyle = PALETTE.teal;
      context.fillRect(48, 380, 548, 4);
      context.font = '46px Arial';
      context.fillText('Research · Teaching', 48, 464);
      const height = portrait.height * 350 / portrait.width;
      context.drawImage(portrait, 650, canvas.height - height, 350, height);
    } else {
      context.scale(canvas.width / 1440, canvas.height / 810);
      context.textBaseline = 'top';
      context.fillStyle = PALETTE.paperLight; context.fillRect(0, 0, 1440, 810);
      context.fillStyle = '#000'; context.font = 'italic 700 32px Georgia';
      context.fillText('Curriculum Vitae', 60, 44);
      context.fillStyle = PALETTE.ink; context.font = '51px Georgia';
      context.fillText('Woon Tak Yuh, MD.', 60, 91);
      context.font = '19px Arial'; context.fillStyle = PALETTE.muted;
      context.fillText('Neurosurgeon · Research · Teaching', 60, 162);
      context.fillStyle = PALETTE.teal; context.font = '15px Arial';
      context.fillText('ACADEMIC INTERESTS', 60, 226);
      context.fillStyle = PALETTE.ink; context.font = '22px Arial';
      context.fillText(academicInterests.slice(0, 3).join(', '), 60, 259);
      context.fillText(academicInterests[3], 60, 291);
      context.fillStyle = PALETTE.line; context.fillRect(60, 338, 825, 1);
      context.fillStyle = PALETTE.teal; context.font = '15px Arial';
      context.fillText('ACADEMIC & PROFESSIONAL ACTIVITIES', 60, 362);
      const drawActivityText = (text: string, x: number, y: number, leading: number) => {
        let line = '';
        let baseline = y;
        for (const word of text.split(/\s+/)) {
          const next = line ? `${line} ${word}` : word;
          if (line && context.measureText(next).width > 396.5) {
            context.fillText(line, x, baseline);
            baseline += leading;
            line = word;
          } else line = next;
        }
        context.fillText(line, x, baseline);
        return baseline + leading;
      };
      const columnBaselines: [number, number] = [399, 399];
      activities.forEach((activity, index) => {
        const column = index < 4 ? 0 : 1;
        const x = column === 0 ? 60 : 488.5;
        const y = columnBaselines[column];
        context.fillStyle = PALETTE.ink;
        context.font = activity.organization === 'Neurospine' || activity.organization === 'JMISST' ? 'italic 17px Georgia' : '17px Arial';
        if (column === 1) {
          context.fillText(activity.organization, x, y);
          const titleWidth = context.measureText(activity.organization).width;
          context.font = '16px Arial'; context.fillStyle = PALETTE.muted;
          context.fillText(`, ${activity.role}`, x + titleWidth, y);
          columnBaselines[column] = y + 20.4 + 24;
        } else {
          let roleY = drawActivityText(activity.organization, x, y, 20.4);
          context.fillStyle = PALETTE.muted; context.font = '16px Arial';
          for (const role of activity.role.split('\n')) roleY = drawActivityText(role, x, roleY + 3, 19.2);
          columnBaselines[column] = roleY + 24;
        }
      });
      context.fillStyle = PALETTE.line; context.fillRect(60, 756, 1320, 1);
      context.fillStyle = PALETTE.teal; context.font = '15px Arial';
      context.fillText('EDUCATION · CAREER · AWARDS · TEACHING & EDUCATION', 60, 772);
      context.imageSmoothingQuality = 'high';
      const portraitWidth = 400;
      const portraitHeight = portrait.height * portraitWidth / portrait.width;
      context.drawImage(portrait, 980, 756 - portraitHeight, portraitWidth, portraitHeight);
      context.fillStyle = PALETTE.line;
      context.fillRect(60, 756, 1320, 1);
    }
    const result = new CanvasTexture(canvas); result.colorSpace = SRGBColorSpace; result.anisotropy = anisotropy;
    return result;
  }, [anisotropy, portrait, phone]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
