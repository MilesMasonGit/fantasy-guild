import { Fragment, forwardRef } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { cn } from '../../utils/cn.js';
import { useClosing, CLOSES } from '../../utils/closing.js';
import { useBesideNav } from '../../hooks/useBesideNav.js';
import { CloseX, PANEL_TITLE_CLASS, PANEL_STRIP_CLASS } from './CloseX.jsx';
import { PixelFrame, FRAME_KIND } from './PixelFrame.jsx';

/**
 * GIModal: A standardized, accessible overlay component built on Headless UI Dialog.
 * Handles focus trapping and smooth enter/exit animations.
 * ⚠️ A window closes on its X, its own buttons and Escape, never on a click outside it (only
 * light pop-ups do that). So Headless UI's own close is switched off and Escape comes from the
 * shared layers (`escapeLayers.js`), one layer per press.
 * `backdrop`: a full panel's colour (`PixelFrame`), e.g. Settings'.
 * `besideNav`: a window over the open screen (Settings) that leaves the bubble menu uncovered and
 * clickable. ⚠️ It is no Headless UI Dialog: a Dialog makes the whole page under it inert, the
 * bubbles included.
 */
const NOOP = () => { };

/** The plain root of a `besideNav` window, beside the bubble menu. */
const BesideNavRoot = forwardRef(({ layerCls, title, children }, ref) => {
    const inset = useBesideNav(true);
    return (
        <div ref={ref} data-gi-modal data-beside-nav="" role="dialog" aria-label={title} className={cn('fixed inset-y-0', layerCls)} style={{ left: 0, right: 0, ...inset }}>
            {children}
        </div>
    );
});
BesideNavRoot.displayName = 'BesideNavRoot';

export const GIModal = ({
    isOpen,
    onClose,
    title,
    children,
    className,
    maxWidth = "max-w-2xl",
    hideClose = false,
    layer = 'modal',
    backdrop = null,
    besideNav = false
}) => {
    // Headless UI always needs a function here, but 'can this be dismissed?' is decided
    // explicitly: a caller that supplies no `onClose`, or passes `hideClose`, gets no dismiss
    // control (so the un-dismissable boot screen shows no X).
    const canClose = !hideClose && typeof onClose === 'function';
    // A window with no X still holds its layer, so Escape closes nothing under it.
    useClosing(!!isOpen, canClose ? onClose : null, { kind: CLOSES.BIG });
    const layerCls = layer === 'inner' ? 'z-(--z-modal-inner)' : 'z-(--z-modal)';
    const Panel = besideNav ? 'div' : Dialog.Panel;
    const Title = besideNav ? 'h3' : Dialog.Title;
    const content = (
        <>
            <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0"
                enterTo="opacity-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100"
                leaveTo="opacity-0"
            >
                <div className={cn(besideNav ? 'absolute' : 'fixed', 'inset-0 bg-black/80 transition-opacity')} />
            </Transition.Child>

            <div className={cn(besideNav ? 'absolute' : 'fixed', 'inset-0 overflow-y-auto')}>
                <div className="flex min-h-full items-center justify-center p-4 text-center">
                    <Transition.Child
                        as={Fragment}
                        enter="ease-out duration-300"
                        enterFrom="opacity-0 scale-95 translate-y-4"
                        enterTo="opacity-100 scale-100 translate-y-0"
                        leave="ease-in duration-200"
                        leaveFrom="opacity-100 scale-100 translate-y-0"
                        leaveTo="opacity-0 scale-95 translate-y-4"
                    >
                        <Panel
                            className={cn(
                                "w-full transform text-left align-middle transition-all relative",
                                maxWidth,
                                className
                            )}
                        >
                            <PixelFrame kind={FRAME_KIND.CHAMFER} backdrop={backdrop} frameClassName="flex flex-col overflow-hidden">
                                {(title || canClose) && (
                                    // The side screens' title strip (`PanelHeader`'s look), on the window's own tint.
                                    <div data-panel-header className={cn('flex items-center justify-between gap-2 px-6 bg-gi-surface/30 shrink-0', PANEL_STRIP_CLASS)}>
                                        {title && (
                                            <Title {...(besideNav ? {} : { as: 'h3' })} data-panel-title className={cn('m-0', PANEL_TITLE_CLASS)}>
                                                {title}
                                            </Title>
                                        )}

                                        {canClose && <CloseX onClick={onClose} className="ml-auto" />}
                                    </div>
                                )}

                                <div className="p-6 flex-1 min-h-0 overflow-hidden">
                                    {children}
                                </div>
                            </PixelFrame>
                        </Panel>
                    </Transition.Child>
                </div>
            </div>
        </>
    );
    return (
        <Transition appear show={isOpen} as={Fragment}>
            {besideNav
                ? <BesideNavRoot layerCls={layerCls} title={title}>{content}</BesideNavRoot>
                : <Dialog as="div" data-gi-modal className={cn('relative', layerCls)} onClose={NOOP}>{content}</Dialog>}
        </Transition>
    );
};

export default GIModal;
