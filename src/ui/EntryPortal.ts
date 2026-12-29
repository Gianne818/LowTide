import { animate, type AnimationPlaybackControls } from 'motion';
import type { Session } from '@supabase/supabase-js';
import {
    isSupabaseConfigured,
    signInAsGuest,
    signInWithEmail,
    signUpWithEmail,
} from '../net/supabaseClient';

export type EntryView = 'landing' | 'auth';
export type AuthMode = 'signin' | 'register';

export interface EntryPortalCallbacks {
    readonly onEnterWithSession: (session: Session) => Promise<void> | void;
    readonly onEnterOffline: (useCachedAccount?: boolean) => void;
    readonly onVisibilityChange?: (open: boolean) => void;
}

const REDUCED_MOTION = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const SPRING_SOFT = { type: 'spring', bounce: 0, duration: 0.38 } as const;
const SPRING_SNAPPY = { type: 'spring', bounce: 0, duration: 0.28 } as const;

export class EntryPortal {
    private readonly elPortal = document.getElementById('entry-portal');
    private readonly elLanding = document.getElementById('entry-landing');
    private readonly elAuth = document.getElementById('entry-auth');

    private readonly btnLandingEnter = document.getElementById(
        'btn-landing-enter',
    ) as HTMLButtonElement | null;
    private readonly btnLandingSecondary = document.getElementById(
        'btn-landing-secondary',
    ) as HTMLButtonElement | null;
    private readonly btnLandingOffline = document.getElementById(
        'btn-landing-offline',
    ) as HTMLButtonElement | null;

    private readonly btnAuthBack = document.getElementById(
        'btn-auth-back',
    ) as HTMLButtonElement | null;
    private readonly tabSignIn = document.getElementById(
        'tab-auth-signin',
    ) as HTMLButtonElement | null;
    private readonly tabRegister = document.getElementById(
        'tab-auth-register',
    ) as HTMLButtonElement | null;
    private readonly elSegThumb = document.getElementById('entry-seg-thumb');
    private readonly elAuthHeading = document.getElementById('auth-heading');
    private readonly elAuthSubheading = document.getElementById('auth-subheading');
    private readonly elAuthForm = document.getElementById('auth-form') as HTMLFormElement | null;
    private readonly elNameGroup = document.getElementById('auth-name-group');
    private readonly inputName = document.getElementById('auth-name') as HTMLInputElement | null;
    private readonly inputEmail = document.getElementById('auth-email') as HTMLInputElement | null;
    private readonly inputPassword = document.getElementById(
        'auth-password',
    ) as HTMLInputElement | null;
    private readonly btnTogglePw = document.getElementById(
        'btn-toggle-password',
    ) as HTMLButtonElement | null;
    private readonly iconPwShow = document.getElementById('icon-pw-show');
    private readonly iconPwHide = document.getElementById('icon-pw-hide');
    private readonly elFeedback = document.getElementById('auth-feedback');
    private readonly elLandingFeedback = document.getElementById('landing-feedback');
    private readonly btnSubmit = document.getElementById(
        'btn-auth-submit',
    ) as HTMLButtonElement | null;
    private readonly btnGuest = document.getElementById(
        'btn-auth-guest',
    ) as HTMLButtonElement | null;
    private readonly btnAuthOffline = document.getElementById(
        'btn-auth-offline',
    ) as HTMLButtonElement | null;

    private readonly callbacks: EntryPortalCallbacks;
    private activeView: EntryView = 'landing';
    private authMode: AuthMode = 'signin';
    private activeSession: Session | null = null;
    private activeDisplayName = '';
    private cachedAccountName: string | null = null;
    private isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
    private openState = false;
    private busy = false;
    private portalAnim: AnimationPlaybackControls | null = null;
    private viewAnim: AnimationPlaybackControls | null = null;
    private thumbAnim: AnimationPlaybackControls | null = null;

    constructor(callbacks: EntryPortalCallbacks) {
        this.callbacks = callbacks;

        this.btnLandingEnter?.addEventListener('click', () => {
            if (this.isOffline) {
                const useCached = Boolean(this.activeSession || this.cachedAccountName);
                this.close();
                this.callbacks.onEnterOffline(useCached);
                return;
            }
            if (this.activeSession) {
                void this.completeWithSession(this.activeSession);
            } else {
                this.showView('auth', 'signin');
            }
        });

        this.btnLandingSecondary?.addEventListener('click', () => {
            if (this.isOffline) {
                this.showFeedback(
                    "You're offline. Continue offline to explore or play downloaded console games.",
                    'info',
                );
                return;
            }
            if (this.activeSession) {
                this.showView('auth', 'signin');
            } else {
                this.showView('auth', 'register');
            }
        });

        this.btnLandingOffline?.addEventListener('click', () => {
            this.close();
            this.callbacks.onEnterOffline(false);
        });

        this.btnAuthBack?.addEventListener('click', () => {
            this.clearFeedback();
            this.showView('landing');
        });

        this.tabSignIn?.addEventListener('click', () => this.setAuthMode('signin'));
        this.tabRegister?.addEventListener('click', () => this.setAuthMode('register'));

        this.btnTogglePw?.addEventListener('click', () => {
            if (!this.inputPassword || !this.btnTogglePw) return;
            const reveal = this.inputPassword.type === 'password';
            this.inputPassword.type = reveal ? 'text' : 'password';
            this.btnTogglePw.setAttribute('aria-pressed', String(reveal));
            this.btnTogglePw.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
            this.iconPwShow?.classList.toggle('hidden', reveal);
            this.iconPwHide?.classList.toggle('hidden', !reveal);
        });

        this.elAuthForm?.addEventListener('submit', (e) => {
            e.preventDefault();
            void this.handleSubmit();
        });

        this.btnGuest?.addEventListener('click', () => {
            void this.handleGuest();
        });

        this.btnAuthOffline?.addEventListener('click', () => {
            this.close();
            this.callbacks.onEnterOffline();
        });

        this.setAuthMode('signin', false);
    }

    public isOpen(): boolean {
        return this.openState;
    }

    public setSession(session: Session | null, displayName?: string): void {
        this.activeSession = session;
        if (!session) {
            this.activeDisplayName = '';
        } else if (displayName !== undefined) {
            this.activeDisplayName = displayName.trim();
        } else if (!this.activeDisplayName) {
            const meta = session.user.user_metadata?.display_name;
            if (typeof meta === 'string' && meta.trim()) {
                this.activeDisplayName = meta.trim();
            }
        }
        this.syncLandingButtons();
    }

    public open(view: EntryView = 'landing', authMode?: AuthMode): void {
        if (!this.elPortal) return;
        this.portalAnim?.stop();
        this.clearFeedback();
        this.syncLandingButtons();

        const wasHidden = !this.openState;
        this.openState = true;
        this.elPortal.style.pointerEvents = '';
        this.elPortal.classList.remove('hidden');
        this.callbacks.onVisibilityChange?.(true);

        if (wasHidden) {
            if (REDUCED_MOTION()) {
                this.portalAnim = animate(this.elPortal, { opacity: [0, 1] }, { duration: 0.16 });
            } else {
                this.portalAnim = animate(
                    this.elPortal,
                    { opacity: [0, 1] },
                    { duration: 0.24, ease: [0.23, 1, 0.32, 1] },
                );
            }
        }

        this.showView(view, authMode, wasHidden);
    }

    public close(): void {
        const portal = this.elPortal;
        if (!portal || (!this.openState && portal.classList.contains('hidden'))) return;
        this.openState = false;
        portal.style.pointerEvents = 'none';
        this.callbacks.onVisibilityChange?.(false);
        this.portalAnim?.stop();

        const anim = animate(
            portal,
            { opacity: [1, 0] },
            REDUCED_MOTION()
                ? { duration: 0.14 }
                : { duration: 0.22, ease: [0.23, 1, 0.32, 1] },
        );
        this.portalAnim = anim;

        const finish = (): void => {
            if (!this.openState && this.portalAnim === anim) {
                portal.classList.add('hidden');
                portal.style.opacity = '';
                portal.style.pointerEvents = '';
            }
        };
        void anim.then(finish);
        window.setTimeout(finish, 280);
    }

    public handleKeyDown(e: KeyboardEvent): boolean {
        if (!this.isOpen()) return false;
        if (e.key === 'Escape' && this.activeView === 'auth') {
            e.preventDefault();
            this.clearFeedback();
            this.showView('landing');
            return true;
        }
        return false;
    }

    public setOfflineState(offline: boolean): void {
        this.isOffline = offline;
        this.syncLandingButtons();
    }

    public setCachedAccount(name: string | null): void {
        this.cachedAccountName = name && name.trim() ? name.trim() : null;
        this.syncLandingButtons();
    }

    private syncLandingButtons(): void {
        if (!this.btnLandingEnter || !this.btnLandingSecondary) return;
        const offlineName = this.activeDisplayName || this.cachedAccountName || '';
        if (this.isOffline) {
            this.btnLandingEnter.textContent = offlineName
                ? `Continue Offline as ${offlineName}`
                : 'Play Offline';
            this.btnLandingSecondary.textContent = 'Offline Mode';
            this.btnLandingOffline?.classList.toggle('hidden', !offlineName);
            return;
        }
        this.btnLandingOffline?.classList.remove('hidden');
        if (this.activeSession) {
            const label = this.activeDisplayName || 'Wanderer';
            this.btnLandingEnter.textContent = `Continue as ${label}`;
            this.btnLandingSecondary.textContent = 'Switch Account';
        } else {
            this.btnLandingEnter.textContent = 'Enter the Valley';
            this.btnLandingSecondary.textContent = 'Create Account';
        }
    }

    private showView(view: EntryView, authMode?: AuthMode, immediate = false): void {
        this.activeView = view;
        if (authMode) this.setAuthMode(authMode, !immediate);

        const incoming = view === 'landing' ? this.elLanding : this.elAuth;
        const outgoing = view === 'landing' ? this.elAuth : this.elLanding;
        if (!incoming || !outgoing) return;

        this.viewAnim?.stop();
        outgoing.classList.add('hidden');
        outgoing.style.opacity = '';
        outgoing.style.transform = '';
        incoming.classList.remove('hidden');

        if (REDUCED_MOTION()) {
            incoming.style.transform = 'none';
            this.viewAnim = animate(incoming, { opacity: [0, 1] }, { duration: 0.16 });
        } else {
            this.viewAnim = animate(
                incoming,
                { opacity: [0, 1], y: [10, 0], scale: [0.96, 1] },
                SPRING_SOFT,
            );
        }

        if (view === 'auth') {
            window.setTimeout(() => {
                if (this.authMode === 'register') {
                    this.inputName?.focus();
                } else {
                    this.inputEmail?.focus();
                }
            }, 60);
        }
    }

    private setAuthMode(mode: AuthMode, animateThumb = true): void {
        this.authMode = mode;
        const isRegister = mode === 'register';
        this.clearFeedback();

        this.tabSignIn?.classList.toggle('is-active', !isRegister);
        this.tabSignIn?.setAttribute('aria-selected', String(!isRegister));
        this.tabRegister?.classList.toggle('is-active', isRegister);
        this.tabRegister?.setAttribute('aria-selected', String(isRegister));

        this.elNameGroup?.classList.toggle('hidden', !isRegister);
        if (this.inputPassword) {
            this.inputPassword.autocomplete = isRegister ? 'new-password' : 'current-password';
        }
        if (this.elAuthHeading) {
            this.elAuthHeading.textContent = isRegister ? 'Begin Your Journey' : 'Welcome Back';
        }
        if (this.elAuthSubheading) {
            this.elAuthSubheading.textContent = isRegister
                ? 'Create a Wanderer profile to save progress and unlock friendships.'
                : 'Sign in to sync your island progress and meet friends.';
        }
        if (this.btnSubmit && !this.busy) {
            this.btnSubmit.textContent = isRegister ? 'Create Account' : 'Sign In';
        }

        if (this.elSegThumb) {
            this.thumbAnim?.stop();
            const targetX = isRegister ? '100%' : '0%';
            if (!animateThumb || REDUCED_MOTION()) {
                this.elSegThumb.style.transform = `translateX(${targetX})`;
            } else {
                this.thumbAnim = animate(this.elSegThumb, { x: targetX }, SPRING_SNAPPY);
            }
        }
    }

    private setBusy(busy: boolean, label?: string): void {
        this.busy = busy;
        if (this.btnSubmit) {
            this.btnSubmit.disabled = busy;
            this.btnSubmit.textContent =
                label ?? (this.authMode === 'register' ? 'Create Account' : 'Sign In');
        }
        if (this.btnGuest) this.btnGuest.disabled = busy;
        if (this.btnLandingEnter) {
            this.btnLandingEnter.disabled = busy;
            if (busy && label) {
                this.btnLandingEnter.textContent = label;
            } else {
                this.syncLandingButtons();
            }
        }
        if (this.btnLandingSecondary) this.btnLandingSecondary.disabled = busy;
    }

    private showFeedback(message: string, tone: 'error' | 'info' = 'error'): void {
        const targets = [this.elFeedback, this.elLandingFeedback];
        for (const el of targets) {
            if (!el) continue;
            el.textContent = message;
            el.classList.remove(
                'hidden',
                'bg-red-500/15',
                'border-red-300/35',
                'text-red-100',
                'bg-emerald-500/15',
                'border-emerald-300/35',
                'text-emerald-100',
            );
            if (tone === 'info') {
                el.classList.add('bg-emerald-500/15', 'border-emerald-300/35', 'text-emerald-100');
            } else {
                el.classList.add('bg-red-500/15', 'border-red-300/35', 'text-red-100');
            }
        }
    }

    private clearFeedback(): void {
        this.elFeedback?.classList.add('hidden');
        this.elLandingFeedback?.classList.add('hidden');
    }

    private async handleSubmit(): Promise<void> {
        if (this.busy) return;
        this.clearFeedback();

        if (this.isOffline) {
            this.showFeedback(
                "You're offline. Continue offline to explore or play downloaded console games.",
                'info',
            );
            return;
        }

        if (!isSupabaseConfigured()) {
            this.showFeedback(
                'Supabase env keys are missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env, or play Solo Offline.',
            );
            return;
        }

        const email = this.inputEmail?.value.trim() ?? '';
        const password = this.inputPassword?.value ?? '';
        const displayName = this.inputName?.value.trim() ?? '';

        if (!email || !email.includes('@')) {
            this.showFeedback('Please enter a valid email address.');
            this.inputEmail?.focus();
            return;
        }
        if (password.length < 6) {
            this.showFeedback('Password must be at least 6 characters.');
            this.inputPassword?.focus();
            return;
        }

        if (this.authMode === 'register') {
            this.setBusy(true, 'Creating account…');
            const res = await signUpWithEmail(email, password, displayName || 'Wanderer');
            this.setBusy(false);
            if (res.error) {
                this.showFeedback(res.error);
                return;
            }
            if (res.needsEmailConfirmation) {
                this.showFeedback(
                    'Account created! Check your email to confirm, then sign in.',
                    'info',
                );
                this.setAuthMode('signin');
                return;
            }
            if (res.session) {
                await this.completeWithSession(res.session);
            }
            return;
        }

        this.setBusy(true, 'Signing in…');
        const res = await signInWithEmail(email, password);
        this.setBusy(false);
        if (res.error) {
            this.showFeedback(res.error);
            return;
        }
        if (res.session) {
            await this.completeWithSession(res.session);
        }
    }

    private async handleGuest(): Promise<void> {
        if (this.busy) return;
        this.clearFeedback();
        if (this.isOffline) {
            this.close();
            this.callbacks.onEnterOffline(false);
            return;
        }
        if (!isSupabaseConfigured()) {
            this.close();
            this.callbacks.onEnterOffline(false);
            return;
        }
        this.setBusy(true, 'Entering as guest…');
        const res = await signInAsGuest(this.inputName?.value.trim() || 'Wanderer');
        this.setBusy(false);
        if (res.error) {
            this.showFeedback(
                `${res.error} (Enable Anonymous Sign-Ins in Supabase Auth, or use Play Solo Offline.)`,
            );
            return;
        }
        if (res.session) {
            await this.completeWithSession(res.session);
        }
    }

    private async completeWithSession(session: Session): Promise<void> {
        this.setSession(session);
        this.setBusy(true, 'Entering valley…');
        try {
            await this.callbacks.onEnterWithSession(session);
            this.close();
        } catch (err) {
            console.error('Failed to enter with session:', err);
            this.showFeedback('Signed in, but failed to sync cloud save. Try again.');
        } finally {
            this.setBusy(false);
        }
    }
}
