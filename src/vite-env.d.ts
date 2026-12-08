/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL?: string;
    readonly VITE_SUPABASE_ANON_KEY?: string;
    readonly VITE_ROOM_WS_URL?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

declare module 'virtual:custom-zone-manifest' {
    export interface CustomZoneManifestEntry {
        readonly id: string;
        readonly name: string;
        readonly lanternIds: readonly string[];
        readonly wispIds: readonly string[];
        readonly defaultLitLanternIds: readonly string[];
        readonly hasPavilion: boolean;
        readonly transitionTargets?: readonly string[];
        readonly specialBoats?: readonly { readonly id: string; readonly message: string }[];
    }
    const manifest: readonly CustomZoneManifestEntry[];
    export default manifest;
}
