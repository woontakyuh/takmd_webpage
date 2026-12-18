import { officeControlHover } from './officeControlHover';
import { tvTeachingTopic } from './tvTeaching';
import { ACADEMIC_OFFICE } from './scene/roomEdition';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ArrangementProvider, useArrangement } from './arrangement';
import { ArrangementControls } from './ArrangementControls';
import { ReadingPanel } from './ReadingPanel';
import { OfficeIcon } from './OfficeIcon';
import { OfficeHelp } from './OfficeHelp';
import { OfficeRoomControls, type RoomControl } from './OfficeRoomControls';
import { MemoryPhoto } from './MemoryPhoto';
import { BookReader } from './BookReader';
import { useOfficeNavigation } from './useOfficeNavigation';
import { OFFICE_HOME, officePathView } from './officeNavigation';
import { viewAfterSceneInspection } from './officeDetailState';
import { LoadingMonitorReader } from './LoadingMonitorReader';
import { PERSONAL_BOOKS, personalBook, type PersonalBookId } from './personalBooks';
import { bookPageAfter } from './personalBookInteraction';
import { PhotoFrameInfo } from './PhotoFrameInfo';
import { SurfboardStory } from './SurfboardStory';
import { officeScene } from './officeBoot';
import { useOfficeRecovery } from './officeRecovery';
import { OfficePoster, SceneBoundary } from './OfficePoster';
import { PHOTO_MEMORIES, selectFamilyPhoto, type PhotoMemory } from './photoMemories';
import type { ExhibitId, HaloSettings, ShadePosition, StudioContent } from './types';
import { featuredPresentation, mediaForPaper, orderedPapers, talkMedia } from './collection';
import { useOfficeLight, LocalClockReadout } from './OfficeTime';
import type { LightMode } from './localTime';
import { changeRoomLights, initialRoomLights, LIGHT_PRESETS, roomZones } from './lightingPresets';
import { PERSONAL_LINKS } from './personal';
import { SceneInspectionProvider, useSceneInspection } from './scene/SceneInspection';
import { officeEntryPhase, officeInitialView, type OfficeEntryPhase } from './officeEntry';

const Scene = lazy(officeScene);
const exhibits = [
  { id: 'ai', label: 'Profile', detail: 'Living CV' },
  { id: 'spine', label: 'Practice', detail: 'Clinical spine surgery' },
  { id: 'research', label: 'Research', detail: 'Papers & ideas' },
  { id: 'education', label: 'Talks', detail: 'Conferences & lectures' },
] as const satisfies readonly { readonly id: ExhibitId; readonly label: string; readonly detail: string }[];
const showCollectionTabs = false;
const socialLinks = [
  { label: 'Email', detail: 'woontak.yuh@gmail.com', href: PERSONAL_LINKS.email },
  { label: 'YouTube', detail: '@tak_md · Shorts', href: PERSONAL_LINKS.youtube },
  { label: 'LinkedIn', detail: 'Woon Tak Yuh', href: PERSONAL_LINKS.linkedin },
  { label: 'Instagram', detail: '@tak_md', href: PERSONAL_LINKS.instagram },
] as const;

export function StudioExperience(content: StudioContent) {
  return <ArrangementProvider><SceneInspectionProvider><OfficeExperience {...content} /></SceneInspectionProvider></ArrangementProvider>;
}
function OfficeExperience(content: StudioContent) {
  useEffect(officeControlHover, []);
  const arrangement = useArrangement();
  const { inspection, setInspection, listening, windowZoom, setWindowZoom } = useSceneInspection();
  const progress = useRef(0);
  const returnFocus = useRef<HTMLElement | null>(null);
  const navigation = useOfficeNavigation();
  const { selected, focused, details } = navigation.view;
  const previousInspectionId = useRef<string | null>(null);
  useLayoutEffect(() => {
    const nextId = inspection?.id ?? null;
    const current = navigation.current.current;
    const next = viewAfterSceneInspection(current, previousInspectionId.current, nextId);
    previousInspectionId.current = nextId;
    if (next !== current) navigation.go(next, true);
  }, [inspection?.id, navigation.current, navigation.go]);
  const monitorScroll = useRef({ scrollTop: 0 });
  const setSelected = useCallback((id: ExhibitId | null) => navigation.go({ focused: id, selected: id, details: null }), [navigation.go]);
  const [selectedBook, setSelectedBook] = useState<PersonalBookId>(PERSONAL_BOOKS[0].id);
  const [bookPageIndex, setBookPageIndex] = useState(-1);
  const [bookshelfVisit, setBookshelfVisit] = useState(0);
  const [bookshelfReady, setBookshelfReady] = useState(false);
  const [familyPhoto] = useState(selectFamilyPhoto);
  const [memory, setMemory] = useState<PhotoMemory | null>(null);
  const openMemory = useCallback(() => { if (!arrangement.editing) setMemory(PHOTO_MEMORIES.ppomppu); }, [arrangement.editing]);
  const [guidedSection, setGuidedSection] = useState<'research' | 1 | 2 | 3 | 4 | null>(ACADEMIC_OFFICE ? 1 : null);
  const [viewCommand, setViewCommand] = useState<{ readonly sequence: number; readonly view: 0 | 1 | 2 | 3 | 4 }>({ sequence: 0, view: ACADEMIC_OFFICE ? 1 : 0 });
  const [lightMode, setLightMode] = useState<LightMode>('local');
  const localLighting = useOfficeLight(lightMode);
  const [roomLights, dispatchLight] = useReducer(changeRoomLights, initialRoomLights);
  const [haloSettings, setHaloSettings] = useState<HaloSettings>({ enabled: null, brightness: 0.65, temperature: 3500 });
  const [roomControl, setRoomControl] = useState<RoomControl | null>(null);
  const roomControlPanel = useRef<HTMLDivElement>(null);
  const lighting = useMemo(() => {
    if (!localLighting) return null;
    const zones = roomZones(roomLights, localLighting.sun.lamp);
    return { ...localLighting, roomZones: zones, sun: { ...localLighting.sun, lamp: zones.master } };
  }, [localLighting, roomLights]);
  const halo = {
    power: (haloSettings.enabled === null ? localLighting?.sun.lamp ?? 0 : Number(haloSettings.enabled)) * haloSettings.brightness,
    brightness: haloSettings.brightness,
    temperature: haloSettings.temperature,
  };
  const openHaloControls = useCallback(() => { if (!arrangement.editing) setRoomControl('halo'); }, [arrangement.editing]);
  const night = (lighting?.sun.daylight ?? 1) < 0.35;
  const [mounted, setMounted] = useState(false);
  const { state: recovery, onRoomReady, onSceneError, onContextLost, onContextRestored } = useOfficeRecovery(mounted);
  const roomReady = recovery.phase === 'ready';
  const sceneFailed = recovery.phase === 'failed';
  const [phoneReader, setPhoneReader] = useState(false);
  const ready = roomReady;
  const [entry, setEntry] = useState<OfficeEntryPhase>(ACADEMIC_OFFICE ? 'complete' : 'seated');
  const [posterHidden, setPosterHidden] = useState(false);
  const onPosterHidden = useCallback(() => setPosterHidden(true), []);
  useLayoutEffect(() => { if (!roomReady) setPosterHidden(false); }, [roomReady]);
  const onEntryComplete = useCallback(() => setEntry(current => current === 'peeking' ? 'reading' : 'complete'), []);
  useLayoutEffect(() => {
    const url = new URL(window.location.href);
    const view = officeInitialView(url);
    setEntry(officeEntryPhase(url));
    setViewCommand({ sequence: 0, view });
    setGuidedSection(view === 1 ? 1 : null);
  }, []);
  const [loadingProfileSession, setLoadingProfileSession] = useState(false);
  const loadingProfileOpen = selected === 'ai' && (phoneReader || loadingProfileSession || !roomReady || sceneFailed);
  useLayoutEffect(() => { setLoadingProfileSession(loadingProfileOpen); }, [loadingProfileOpen]);
  useEffect(() => {
    // The poster reports when its fade has finished; if a browser never delivers that report, do not leave the visitor seated forever.
    if (!ready || posterHidden || entry !== 'seated') return;
    const timer = window.setTimeout(() => setPosterHidden(true), 3000);
    return () => window.clearTimeout(timer);
  }, [ready, posterHidden, entry]);
  useEffect(() => {
    if (!posterHidden || !roomReady) return;
    if (entry === 'seated') setEntry(selected || details ? 'peeking' : 'revealing');
    if (entry === 'reading' && !selected && !details) setEntry('revealing');
  }, [entry, selected, details, roomReady, posterHidden]);
  const [zoomed, setZoomed] = useState(false);
  const [explored, setExplored] = useState(false);
  const [compact, setCompact] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shades, setShades] = useState<ShadePosition>('stacked');
  const [paperId, setPaperId] = useState(() => orderedPapers(content.publications)[0]?.id ?? null);
  const paperIdRef = useRef(paperId);
  const [paperTurn, setPaperTurn] = useState(0);
  const [paperDirection, setPaperDirection] = useState<1 | -1>(1);
  const [talkId, setTalkId] = useState<string | null>(null);
  const [talkSlideIndex, setTalkSlideIndex] = useState(0);
  const publication = content.publications.find(paper => paper.id === paperId) ?? null;
  const presentation = content.presentations.find(talk => talk.id === talkId) ?? null;
  const slides = talkMedia.find(media => media.id === talkId)?.slides ?? [];
  const collection = { publication, paperMedia: mediaForPaper(publication), paperTurn, paperDirection,
    paperIndex: Math.max(0, orderedPapers(content.publications).findIndex(paper => paper.id === paperId)),
    paperCount: content.publications.length, presentation, talkSlide: slides[talkSlideIndex] ?? null };
  const selectPaper = useCallback((id: string) => {
    const papers = orderedPapers(content.publications);
    const nextIndex = papers.findIndex(paper => paper.id === id);
    const currentIndex = papers.findIndex(paper => paper.id === paperIdRef.current);
    if (nextIndex < 0) return;
    setSelected('research');
    if (nextIndex === currentIndex) return;
    paperIdRef.current = id;
    setPaperDirection(nextIndex >= currentIndex ? 1 : -1);
    setPaperId(id); setPaperTurn(turn => turn + 1);
  }, [content.publications, setSelected]);
  const onPaperStep = useCallback((direction: 1 | -1) => {
    const papers = orderedPapers(content.publications);
    const index = papers.findIndex(paper => paper.id === paperIdRef.current);
    const adjacent = index >= 0 ? papers[index + direction] : undefined;
    if (adjacent) selectPaper(adjacent.id);
  }, [content.publications, selectPaper]);
  const selectTalk = (id: string | null) => { setTalkId(id); setTalkSlideIndex(0); if (id) setSelected('education'); };

  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 759px)');
    const reader = window.matchMedia('(max-width: 759px), (max-height: 500px) and (pointer: coarse)');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => { setCompact(mobile.matches); setPhoneReader(reader.matches); setReducedMotion(motion.matches); };
    sync();
    setMounted(true);
    mobile.addEventListener('change', sync);
    reader.addEventListener('change', sync);
    motion.addEventListener('change', sync);
    return () => { mobile.removeEventListener('change', sync); reader.removeEventListener('change', sync); motion.removeEventListener('change', sync); };
  }, []);

  const featuredTalk = featuredPresentation(content.presentations);
  const open = useCallback((id: ExhibitId) => {
    if (arrangement.editing) return;
    if (roomReady && entry !== 'peeking' && entry !== 'reading') setEntry('complete');
    // Remember the control that opened this only if it is one the visitor can see. Falling back to the hidden
    // accessibility trigger put keyboard focus on it at close, and :focus-visible then revealed "Research: Papers &
    // ideas" at the top of the room long after the visitor had moved on.
    const active = document.activeElement;
    returnFocus.current = active instanceof HTMLElement && active.closest('button, a') && !active.closest('.office-secret-trigger') ? active : null;
    if (id === 'education') setTalkId(current => current ?? featuredTalk?.id ?? null);
    setExplored(true); setSelected(id);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [featuredTalk?.id, arrangement.editing, setSelected, roomReady, entry]);
  const openAwardPhoto = useCallback(() => open('award-photo'), [open]);
  const openLoadingProfile = () => open('ai');
  const approach = (id: ExhibitId) => {
    if (arrangement.editing) return;
    if (id === 'award') openAwardPhoto();
    // Inside a guided view the visitor already stands at its objects: the spine model in UBE & Teaching, the gi in
    // Work & Life Balance open on the first touch, as the workshop objects and the surfboard beside them do.
    else if (id === 'ai' || id === 'education' || id === 'family' || id === 'award-photo' || id === 'surfing' || (id === 'spine' && guidedSection === 2) || (id === 'bjj' && guidedSection === 4) || navigation.current.current.focused === id) open(id);
    // Research is one book, so reaching it by tab or by touching the folio must give the same screen, not the same
    // camera under different titling.
    else { setExplored(true); if (id === 'research') setGuidedSection('research'); navigation.go({ focused: id, selected: null, details: null }); }
  };
  const selectBook = (id: PersonalBookId) => { setSelectedBook(id); setBookPageIndex(-1); open('books'); };
  const approachBookshelf = () => { setBookshelfReady(false); setBookshelfVisit(visit => visit + 1); open('bookshelf'); };
  const stepBook = useCallback((direction: 1 | -1) => {
    if (selected !== 'books') return;
    setBookPageIndex(index => bookPageAfter(index, personalBook(selectedBook).pages.length, direction));
  }, [selected, selectedBook]);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const exhibit = query.get('exhibit');
    if (exhibit === 'education') {
      const talk = content.presentations.find(item => item.id === query.get('talk'));
      if (talk) setTalkId(talk.id);
    } else if (exhibit === 'research') {
      const paper = content.publications.find(item => item.id === query.get('paper') || item.doiUrl === query.get('paper'));
      if (paper) { setPaperId(paper.id); paperIdRef.current = paper.id; }
    }
  }, []);
  const goToView = useCallback((view: 0 | 1 | 2 | 3 | 4) => {
    setGuidedSection(view === 0 ? null : view);
    setEntry('complete');
    setExplored(true);
    setInspection(null);
    setZoomed(false);
    navigation.go(OFFICE_HOME);
    progress.current = view / 4;
    setViewCommand(previous => ({ sequence: previous.sequence + 1, view }));
  }, [navigation.go, setInspection]);

  const close = useCallback(() => {
    const current = navigation.current.current;
    if (ACADEMIC_OFFICE && current.selected === 'education' && !current.details) goToView(1);
    else navigation.close();
    requestAnimationFrame(() => {
      const target = returnFocus.current ?? document.querySelector<HTMLElement>('.studio-scene');
      returnFocus.current = null;
      target?.focus({ preventScroll: true });
    });
  }, [navigation.close, navigation.current, goToView]);

  useEffect(() => {
    const navigate = (href: string) => {
      const url = new URL(href, window.location.href);
      if (url.origin !== window.location.origin && url.origin !== 'https://takmd.com') return false;
      const next = officePathView(url.pathname + url.search + url.hash, navigation.current.current);
      if (!next) return false;
      if (roomReady) setEntry('complete');
      setExplored(true);
      const requestedTalk = next.selected === 'education'
        ? content.presentations.find(talk => talk.id === url.searchParams.get('talk')) : undefined;
      if (next.selected === 'education') {
        setInspection(null);
        setTalkId(value => requestedTalk?.id ?? value ?? featuredTalk?.id ?? null);
        if (requestedTalk) setTalkSlideIndex(0);
      }
      // Opening one object's page while another's is open replaces it: the close control then returns to the room,
      // not to the page that was underneath.
      const switching = Boolean(navigation.current.current.details) && Boolean(next.details);
      navigation.go(next, switching);
      if (requestedTalk) {
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.set('talk', requestedTalk.id);
        window.history.replaceState(window.history.state, '', currentUrl.pathname + currentUrl.search);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      return true;
    };
    const onLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.hasAttribute('download') || anchor.getAttribute('href')?.startsWith('#')) return;
      if (navigate(anchor.href)) { event.preventDefault(); event.stopPropagation(); }
    };
    const onNavigate = (event: Event) => { if (event instanceof CustomEvent && typeof event.detail === 'string') navigate(event.detail); };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (inspection?.seat === 'chair' && document.getElementById('armchair-info')?.matches(':popover-open')) return;
      if (inspection?.seat || inspection?.id === 'window') { event.preventDefault(); setInspection(null); return; }
      if (guidedSection !== null && !navigation.current.current.selected && !navigation.current.current.details && !inspection) { event.preventDefault(); goToView(0); return; }
      if (navigation.current.current.focused || navigation.current.current.details) { event.preventDefault(); close(); }
    };
    document.addEventListener('click', onLink, true);
    const onZoomed = (event: Event) => { if (event instanceof CustomEvent) setZoomed(event.detail === true); };
    window.addEventListener('office:zoomed', onZoomed);
    window.addEventListener('office:navigate', onNavigate);
    window.addEventListener('keydown', onEscape);
    return () => { window.removeEventListener('office:zoomed', onZoomed); document.removeEventListener('click', onLink, true); window.removeEventListener('office:navigate', onNavigate); window.removeEventListener('keydown', onEscape); };
  }, [navigation.go, navigation.current, close, featuredTalk?.id, content.presentations, setInspection, guidedSection, inspection, roomReady]);
  useEffect(() => { if (inspection) window.scrollTo({ top: 0, behavior: 'instant' }); }, [inspection]);
  // Safari's own pinch gesture can still start outside the office element (the safe areas); keep it for the CV only.
  useEffect(() => {
    if (selected === 'ai') return;
    const block = (event: Event) => event.preventDefault();
    document.addEventListener('gesturestart', block, { passive: false });
    return () => document.removeEventListener('gesturestart', block);
  }, [selected]);


  // Each view names what is in front of the visitor and what to do with it, instead of repeating one house line.
  const guided = guidedSection === 'research' ? { title: 'Research.', kicker: 'PEER-REVIEWED WORK · OPEN THE FOLIO' }
    : guidedSection === 1 ? { title: ACADEMIC_OFFICE ? 'Front.' : 'Talks & Recognition.', kicker: ACADEMIC_OFFICE ? 'WOON TAK YUH, MD · THE ACADEMIC OFFICE' : 'LECTURES, PRESENTATIONS, AND AWARDS' }
    : guidedSection === 2 ? { title: 'UBE & Teaching.', kicker: 'CONCEPT, EXPANDING INDICATIONS, AND TRAINING' }
    : guidedSection === 3 ? { title: 'Liquor & Music.', kicker: 'SINGLE MALTS, SIX STRINGS, AND ONE MUSIC VIDEO' }
    : guidedSection === 4 ? { title: 'Work & Life Balance.', kicker: 'THE OPERATING ROOM, THE MAT, AND THE SEA' }
    : { title: 'The office.', kicker: 'WOON TAK YUH, MD · TOUCH ANYTHING' };
  const tvTeachingPath = ACADEMIC_OFFICE && tvTeachingTopic(details) ? details : null;

  // The /ube page belongs to the endoscope tray even though it selects the spine model, so the address decides first.
  const readingObject = !compact || tvTeachingPath ? null
    : details?.startsWith('/ube') ? 'Workshop /ube'
    : details?.startsWith('/workshops/dummy') ? 'Workshop /workshops/dummy'
    : details?.startsWith('/workshops/animal-pig') ? 'Workshop /workshops/animal-pig'
    : selected === 'spine' ? 'Exhibit spine'
    : null;
  const guidedTitle = guided.title;
  const showOverviewReturn = Boolean(focused || selected || details || inspection || zoomed);

  return <div className="studio" data-seat={inspection?.seat} data-entry={entry} data-desk-ready={ready} data-room-ready={roomReady} data-guided={guidedSection ?? undefined} data-night={lighting ? night : typeof document !== 'undefined' && document.querySelector('.studio')?.getAttribute('data-night') === 'true'} data-selected={selected ?? focused ?? (details ? 'details' : undefined)} data-reading={selected ?? undefined} data-approached={focused ?? undefined} data-inspecting={inspection?.seat ?? (inspection?.id === 'window' ? 'window' : inspection ? 'whisky' : undefined)} data-explored={explored} data-arranging={arrangement.editing}>
    <section className="studio-stage" aria-label="TakMD's office">
      <div className="studio-scene" aria-label="Explore the office" aria-describedby="office-help" tabIndex={0}
        onPointerDown={() => setExplored(true)} onWheelCapture={() => setExplored(true)}
        onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_'].includes(event.key)) setExplored(true); }}>
        <div style={{ display: 'contents' }} inert={loadingProfileOpen || !roomReady} aria-hidden={loadingProfileOpen || undefined}><SceneBoundary key={recovery.canvas} onError={onSceneError}>{mounted && lighting && !sceneFailed && <Suspense fallback={null}>
          <Scene publications={content.publications} publicationsUpdatedAt={content.updatedAt} onPaper={selectPaper} tvTeachingPath={tvTeachingPath} entry={entry} onEntryComplete={onEntryComplete} ready={ready} roomReady={roomReady} onRoomReady={onRoomReady} paused={loadingProfileOpen && entry !== 'peeking'} focused={loadingProfileOpen ? null : focused} guidedSection={guidedSection} readingObject={readingObject} monitorScroll={monitorScroll.current} selectedBook={selectedBook} bookPageIndex={bookPageIndex} onBookSelect={selectBook} onBookStep={stepBook} onBookshelfApproach={approachBookshelf} bookshelfVisit={bookshelfVisit} bookshelfReady={bookshelfReady} onBookshelfReady={setBookshelfReady} familyPhotoSrc={familyPhoto.src} progress={progress} selected={loadingProfileOpen ? null : selected} night={night} lighting={lighting} roomPalette={LIGHT_PRESETS[roomLights.preset]} onStandChange={(index, on) => dispatchLight({ type: 'stand', index, on })} shades={shades} halo={halo} onHaloControls={openHaloControls} onRoomControl={setRoomControl} roomControlPanel={roomControlPanel} reducedMotion={reducedMotion} compact={compact} collection={collection} viewCommand={viewCommand} presentations={content.presentations} onSelect={approach} onClose={close} onClaudeSticker={openMemory} onAwardPhoto={() => approach('award-photo')} onPaperStep={onPaperStep} onTalk={selectTalk} onTalkSlide={setTalkSlideIndex} contextLost={recovery.phase === 'lost'} generation={recovery.scene} onContextLost={onContextLost} onContextRestored={onContextRestored} />
        </Suspense>}</SceneBoundary></div>
        <OfficePoster ready={roomReady} failed={sceneFailed} night={lighting ? night : null} onHidden={onPosterHidden} />
        <button className="office-secret-trigger" id="studio-exhibit-books" onClick={approachBookshelf}>Browse personal books</button>
        <button className="office-secret-trigger" onClick={openMemory} aria-label="Claude sticker">Claude sticker</button>
        {selected === 'award-photo'
          ? <a className="office-secret-trigger" id="studio-exhibit-award" href={PERSONAL_LINKS.awardShort} target="_blank" rel="noopener noreferrer">Watch the award-winning Short on YouTube (opens in a new tab)</a>
          : <button className="office-secret-trigger" id="studio-exhibit-award" onClick={openAwardPhoto}>Inspect the gold award</button>}
        <button className="office-secret-trigger" id="studio-exhibit-award-photo" onClick={openAwardPhoto}>View the KOSESS award photograph</button>
        <button className="office-secret-trigger" id="studio-exhibit-surfing" onClick={() => open('surfing')}>Explore the Bing Beacon surfboard</button>
        {!showCollectionTabs && exhibits.map(item => <button className="office-secret-trigger" id={`studio-exhibit-${item.id}`} key={item.id} onClick={() => item.id === 'ai' && (!ready || sceneFailed) ? openLoadingProfile() : open(item.id)}>{item.label}: {item.detail}</button>)}
        {!showCollectionTabs && <button className="office-secret-trigger" id="studio-exhibit-projects" onClick={() => open('projects')}>AI projects</button>}
      </div>
      <header className="studio-header">
        <div className="office-title"><p className="studio-kicker">{guided.kicker}</p><h1>{guidedTitle}</h1>{guidedSection !== null && <button className="office-guided-close" aria-label="Close guided view" onClick={() => goToView(0)}><OfficeIcon name="close" /></button>}</div>
        <nav aria-label="Office navigation"><a href="/cv">Living CV</a><a href="/contact">Contact <span aria-hidden="true">↗</span></a></nav>
      </header>
      <div className="studio-tools">
        <div id="office-music-control" className="office-music-host"
          style={inspection?.seat === 'sofa' && listening ? { visibility: 'visible', pointerEvents: 'auto' } : undefined} />
        <button onClick={() => goToView(0)} aria-label="Return to the overview" style={showOverviewReturn ? { visibility: 'hidden' } : undefined}><OfficeIcon name="overview" /><span>Overview</span></button>
        <button onClick={() => setLightMode(value => value === 'local' ? 'day' : value === 'day' ? 'evening' : 'local')}
          aria-label={lightMode === 'local' ? 'Local light · Preview daylight' : lightMode === 'day' ? 'Daylight preview · Preview evening' : 'Evening preview · Return to local light'}
          title="Light follows your time zone’s approximate sun position. Click to preview other lighting.">
          <OfficeIcon name={lightMode === 'local' ? 'clock' : lightMode === 'day' ? 'sun' : 'moon'} /><span>{lightMode === 'local' ? 'Local light' : lightMode === 'day' ? 'Daylight preview' : 'Evening preview'}</span>
        </button>
        <OfficeRoomControls panelRef={roomControlPanel} preset={roomLights.preset} onPreset={preset => dispatchLight({ type: 'preset', preset })}
          control={roomControl} onClose={() => setRoomControl(null)} shades={shades}
          indicator={lighting?.roomZones.indicator ?? 'off'} automaticLight={roomLights.manual === null} onShades={setShades}
          onLights={on => dispatchLight({ type: 'power', on })}
          onAutomaticLight={() => dispatchLight({ type: 'auto' })} roomBrightness={roomLights.brightness}
          onRoomBrightness={value => dispatchLight({ type: 'brightness', value })}
          haloSettings={haloSettings} haloOn={halo.power > 0} onHaloSettings={setHaloSettings} />
        {!ACADEMIC_OFFICE && <ArrangementControls onStart={() => { setRoomControl(null); setSelected(null); }} />}
        <LocalClockReadout />
      </div>
      <div className="office-bottom">
        <div className="office-summary">
          <div className="office-guided" aria-label="Guided views">
            <button onClick={() => goToView(0)}>Overview</button>
            {ACADEMIC_OFFICE && <button onClick={() => goToView(1)}>Front</button>}
            <button onClick={() => { setGuidedSection(null); open('ai'); }}>CV</button>
            <button onClick={() => { if (ACADEMIC_OFFICE) { setGuidedSection(null); open('education'); } else goToView(1); }}>{ACADEMIC_OFFICE ? 'Talks' : 'Talks & Recognition'}</button>
            <button onClick={() => { setGuidedSection('research'); setEntry('complete'); setExplored(true); navigation.go({ focused: 'research', selected: null, details: null }); }}>Research</button>
            <button onClick={() => goToView(2)}>UBE &amp; Teaching</button>
            {!ACADEMIC_OFFICE && <><button onClick={() => goToView(3)}>Liquor &amp; Music</button><button onClick={() => goToView(4)}>Work &amp; Life Balance</button></>}
          </div>
        </div>
        <footer className="studio-stage-footer">
        <OfficeHelp ready={ready} explored={explored} compact={compact} onControl={setRoomControl} />
        {showCollectionTabs && <div className="studio-collection">
          <p id="office-collection-hint" className="office-collection-hint">Swipe to browse all seven <span aria-hidden="true">→</span></p>
          <nav className="studio-exhibits" aria-label="Office collection" aria-describedby="office-collection-hint">
            {exhibits.map(item => <button className="studio-exhibit" id={`studio-exhibit-${item.id}`} key={item.id} aria-label={`${item.label}: ${item.detail}`} aria-pressed={selected === item.id} onClick={() => item.id === 'ai' && (!ready || sceneFailed) ? openLoadingProfile() : open(item.id)}><OfficeIcon name={item.id === 'ai' ? 'cv' : item.id} /><span>{item.label}<small>{item.detail}</small></span></button>)}
            <a className="studio-exhibit studio-exhibit-workshop" href="/education#overview" aria-label="Education: Workshops & training"><OfficeIcon name="workshop" /><span>Education<small>Workshops & training</small></span></a>
            <button className="studio-exhibit" id="studio-exhibit-projects" aria-pressed={selected === 'projects'} onClick={() => open('projects')}><OfficeIcon name="projects" /><span>AI projects<small>Builds, talks & papers</small></span></button>
            <button className="studio-exhibit" popoverTarget="office-social-links" aria-controls="office-social-links" aria-haspopup="dialog"><OfficeIcon name="social" /><span>Connect<small>Email & social</small></span></button>
          </nav>
          <div id="office-social-links" className="office-social-links" popover="auto" role="dialog" aria-label="Connect">
            <div className="office-social-heading"><span>Connect</span><button popoverTarget="office-social-links" popoverTargetAction="hide" aria-label="Close Connect links"><OfficeIcon name="close" /></button></div>
            {socialLinks.map(link => <a key={link.label} href={link.href} target={link.label === 'Email' ? undefined : '_blank'} rel="noopener noreferrer"><span>{link.label}<small>{link.detail}</small></span><span aria-hidden="true">↗</span></a>)}
          </div>
        </div>}
        </footer>
      </div>
    </section>
    {loadingProfileOpen && <LoadingMonitorReader publicationCount={content.publications.length} presentationCount={content.presentations.length} onClose={close} scrollState={monitorScroll.current} />}
    {/* The academic office already offers CV and Research in its tab row, and this pair would sit on the loading status. */}
    {!ACADEMIC_OFFICE && !roomReady && !selected && !details && <nav className="office-desk-entry" aria-label="Start at the desk"><button onClick={() => open('ai')}>Read CV</button><button onClick={() => open('research')}>Publications</button></nav>}
    {inspection?.id === 'window' && <div className="han-optics" role="group" aria-label="River view magnification">
      {[1, 2, 4, 6].map(power => <button key={power} type="button" aria-pressed={windowZoom === power}
        onClick={() => setWindowZoom(power)}>{power}×</button>)}
    </div>}
    {inspection?.seat === 'chair' && <>
      <button type="button" className="office-overview-return chair-info-button" popoverTarget="armchair-info">Chair details</button>
      <aside id="armchair-info" popover="auto" className="settee-note" aria-label="Guest armchair">
        <button type="button" popoverTarget="armchair-info" popoverTargetAction="hide" aria-label="Close chair details">×</button>
        <strong>Florence Knoll Lounge Chair</strong>
        <p>Knoll · 1205S1</p>
        <small>81.9 × 81.9 × 79.4 cm</small>
      </aside>
    </>}
    {inspection?.seat ? <button type="button" className="office-overview-return" onClick={() => setInspection(null)} aria-label="Stand up"><OfficeIcon name="close" /><span>Stand up</span></button>
      : inspection?.id === 'window' ? <button className="office-overview-return" onClick={() => setInspection(null)} aria-label="Close window view"><OfficeIcon name="close" /><span>Back to room</span></button> : showOverviewReturn && <button className="office-overview-return" onClick={() => goToView(0)} aria-label="Return to the overview"><OfficeIcon name="overview" /><span>Overview</span></button>}
    <ReadingPanel {...content} detailsPath={tvTeachingPath ? null : details} selected={details ? null : (ACADEMIC_OFFICE && selected === 'research' && !compact) || selected === 'ai' || selected === 'education' || selected === 'family' || selected === 'award-photo' || selected === 'books' || selected === 'bookshelf' || selected === 'surfing' ? null : selected} collection={collection} onPaper={selectPaper} onTalk={selectTalk} talkSlideIndex={talkSlideIndex} onTalkSlide={setTalkSlideIndex} onClose={close} />
    {zoomed && <div className="office-approach-actions"><button className="studio-icon-button" onClick={() => window.dispatchEvent(new Event('office:zoom-close'))} aria-label="Return from closer view"><OfficeIcon name="close" /></button></div>}
    {!zoomed && !selected && focused && !details && <div className="office-approach-actions"><button className="studio-icon-button" onClick={close} aria-label="Return to previous office view"><OfficeIcon name="close" /></button><button onClick={() => open(focused)}>{focused === 'spine' ? 'UBE & Teaching' : <>Open {focused === 'ai' ? 'monitor' : focused === 'education' ? 'TV' : 'object'}</>}</button></div>}
    {(selected === 'family' || selected === 'award-photo') && <PhotoFrameInfo memory={selected === 'family' ? familyPhoto : PHOTO_MEMORIES['kosess-award']} variant={selected === 'award-photo' ? 'award-pair' : 'frame'} onClose={close} />}
    {ready && selected === 'surfing' && !details && !inspection && <SurfboardStory onClose={close} />}
    {(selected === 'books' || selected === 'bookshelf') && <BookReader selectedBook={selectedBook} pageIndex={bookPageIndex} browsingShelf={selected === 'bookshelf'} onBookSelect={selectBook} onPageChange={setBookPageIndex} onClose={close} />}
    {memory && <MemoryPhoto memory={memory} onClose={() => setMemory(null)} />}
  </div>;
}
