import { librarySample } from './officeFinishes';
import { faceOut } from './modularParts';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils } from 'three';
import type { Group } from 'three';
import type { ExhibitId } from '../types';
import { BOOK_READING_CENTER, BOOK_SHELF_TOP, PERSONAL_BOOKS } from '../personalBooks';
import type { PersonalBook, PersonalBookId } from '../personalBooks';
import { awardBay } from './shelfLayout';
import { Interactive } from './Interactive';
import { PhysicalBook } from './PhysicalBook';
import { canReadShelfBook } from '../personalBookInteraction';
import { useIdleDetail } from './motionIdle';

type BookshelfBooksProps = {
  readonly selected: ExhibitId | null;
  readonly selectedBook: PersonalBookId;
  readonly pageIndex: number;
  readonly reducedMotion: boolean;
  readonly onBookSelect: (id: PersonalBookId) => void;
  readonly onBookStep: (direction: 1 | -1) => void;
  readonly onApproach: () => void;
  readonly shelfReady: boolean;
  readonly onShelfReady: (ready: boolean) => void;
};

const rack = librarySample !== 'S0';
const BOOK_GAP = .003;
const SHELF_SPINE_Z = 3.004;
const SHELF_LEFT_STOP = awardBay + (PERSONAL_BOOKS.reduce((width, book) => width + book.thickness, 0)
  + BOOK_GAP * (PERSONAL_BOOKS.length - 1)) / 2;

export function BookshelfBooks(props: BookshelfBooksProps) {
  const extractedBook = useRef<PersonalBookId | null>(null);
  useFrame(({ camera }) => {
    if (props.selected !== 'bookshelf') return;
    const ready = canReadShelfBook(camera.position);
    if (ready !== props.shelfReady) props.onShelfReady(ready);
  });
  let offset = 0;
  return <group name="owner-photographed-personal-library">
    {PERSONAL_BOOKS.map(book => {
      const display = rack && faceOut(book.id);
      const x = display ? awardBay + (book.id === 'emory' ? .335 : .082)
        : (rack ? awardBay-.137 : SHELF_LEFT_STOP) - offset - book.thickness/2;
      if (!display) offset += book.thickness + BOOK_GAP;
      return <ShelfBook key={book.id} book={book} shelfX={x} extractedBook={extractedBook} {...props} />;
    })}
  </group>;
}

function ShelfBook({ book, shelfX, extractedBook, selected, selectedBook, pageIndex, reducedMotion, onBookSelect, onBookStep, onApproach }: BookshelfBooksProps & {
  readonly book: PersonalBook;
  readonly shelfX: number;
  readonly extractedBook: RefObject<PersonalBookId | null>;
}) {
  const camera = useThree(state => state.camera);
  const display = rack && faceOut(book.id);
  const tilt = display ? .34 : 0;
  const yaw = display ? -Math.PI : -Math.PI / 2;
  const shelfY = BOOK_SHELF_TOP + book.height/2 * Math.cos(tilt) + (display ? .029 : 0);
  const shelfZ = display ? 2.981 + book.height/2 * Math.sin(tilt) : SHELF_SPINE_Z;
  const active = selected === 'books' && selectedBook === book.id;
  const group = useRef<Group>(null);
  const progress = useRef(0);
  const opening = useRef(0);
  const readingOffset = useRef(0);
  const hoverOffset = useRef(0);
  const previousPage = useRef(pageIndex);
  const [hovered, setHovered] = useState(false);
  const [detailsRequested, setDetailsRequested] = useState(active);
  const loadCover = useIdleDetail(active);
  const visiblePageIndex = active ? pageIndex : previousPage.current;
  const page = book.pages[visiblePageIndex];
  const selectBook = () => {
    if (canReadShelfBook(camera.position)) onBookSelect(book.id);
    else onApproach();
  };

  useEffect(() => {
    if (!active) return;
    if (loadCover) setDetailsRequested(true);
    previousPage.current = pageIndex;
  }, [active, loadCover, pageIndex]);

  useFrame((_, delta) => {
    const object = group.current;
    if (!object) return;
    const canExtract = active && (extractedBook.current === null || extractedBook.current === book.id);
    if (canExtract) extractedBook.current = book.id;
    progress.current = reducedMotion ? Number(canExtract) : MathUtils.damp(progress.current, Number(canExtract), 8, Math.min(delta, .1));
    if (!active && progress.current < .003 && extractedBook.current === book.id) extractedBook.current = null;
    const pull = MathUtils.smoothstep(progress.current, 0, .5);
    const turn = MathUtils.smoothstep(progress.current, .5, 1);
    opening.current = MathUtils.smoothstep(progress.current, .72, 1);
    const offsetTarget = page ? (book.id === 'csrs' && !page.left ? book.width * .43 : 0) : book.width / 2;
    readingOffset.current = reducedMotion ? offsetTarget : MathUtils.damp(readingOffset.current, offsetTarget, 8, delta);
    hoverOffset.current = reducedMotion ? Number(hovered) : MathUtils.damp(hoverOffset.current, Number(hovered), 8, delta);
    const readingX = BOOK_READING_CENTER[0] + readingOffset.current;
    object.position.set(
      MathUtils.lerp(shelfX, readingX, turn),
      MathUtils.lerp(shelfY, BOOK_READING_CENTER[1], turn),
      MathUtils.lerp(shelfZ - hoverOffset.current * .007, BOOK_READING_CENTER[2], pull),
    );
    object.rotation.set(MathUtils.lerp(tilt, .65, turn), MathUtils.lerp(yaw, -Math.PI, turn), 0);
  });

  return <group ref={group} position={[shelfX, shelfY, shelfZ]}
    rotation={[tilt, yaw, 0]} name={`shelf-book-${book.id}`}>
    <Interactive id="books" selected={selected} onSelect={selectBook}
      onActivate={active ? undefined : selectBook} position={[0, 0, 0]} reducedMotion={reducedMotion}
      onHoverChange={setHovered} name={`Read ${book.title}`}>
      <PhysicalBook book={book} display={display} spineDetail={selected === 'bookshelf' || selected === 'books'} showDetails={detailsRequested} page={page}
        openAmount={opening} reducedMotion={reducedMotion} active={active} onPageStep={onBookStep} />
    </Interactive>
  </group>;
}
