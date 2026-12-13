import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Heart,
  Pin,
  Play,
  Plus,
  X,
} from "lucide-react";
import { CoverSquare } from "@/components/ui/CoverSquare";
import { PlaylistView } from "@/components/playlist/PlaylistView";
import { LIKED_PLAYLIST_ID, usePlayerStore } from "@/store/usePlayerStore";
import type { Playlist } from "@/types/music";

export const LibraryPage: React.FC = () => {
  const {
    playlists,
    tracks,
    savedTracks,
    radarAlbumsCache,
    searchResults,
    shortcuts,
    likedTrackIds,
    selectedPlaylistId,
    openPlaylist,
    closePlaylist,
    playTrack,
    toggleShortcut,
    moveShortcut,
    removeShortcut,
    createPlaylist,
  } = usePlayerStore();

  const [isAddShortcutOpen, setIsAddShortcutOpen] = useState(false);
  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [newListDesc, setNewListDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const likedVirtualPlaylist: Playlist = useMemo(
    () => ({
      id: LIKED_PLAYLIST_ID,
      uri: "",
      title: "Beğenilen Şarkılar",
      description: "Kütüphanene kaydettiğin ve Keşfet'ten beğendiğin parçalar",
      owner: "Senin Kitaplığın",
      coverUrl: savedTracks[0]?.coverUrl || tracks[0]?.coverUrl || "",
      accentColor: "#F4F2EC",
      type: "playlist",
      trackIds:
        savedTracks.length > 0
          ? savedTracks.map((t) => t.id)
          : likedTrackIds,
    }),
    [savedTracks, tracks, likedTrackIds],
  );

  const selectedPlaylist =
    selectedPlaylistId === LIKED_PLAYLIST_ID
      ? likedVirtualPlaylist
      : (playlists.find((p) => p.id === selectedPlaylistId) ??
        (selectedPlaylistId
          ? (radarAlbumsCache[selectedPlaylistId] ??
            searchResults?.playlists.find((p) => p.id === selectedPlaylistId))
          : undefined));

  if (selectedPlaylist) {
    return <PlaylistView playlist={selectedPlaylist} onBack={closePlaylist} />;
  }

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim() || creating) return;
    setCreating(true);
    const created = await createPlaylist(newListName, newListDesc);
    setCreating(false);
    if (created) {
      setNewListName("");
      setNewListDesc("");
      setIsCreatePlaylistOpen(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 pb-44 pt-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.03em] text-[var(--semruk-text)]">
            Kitaplık
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--semruk-muted)]">
            Sabitlenmiş kısayolların, çalma listelerin ve kayıtlı albümlerin
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsCreatePlaylistOpen((v) => !v);
              setIsAddShortcutOpen(false);
            }}
            className="semruk-card semruk-card-hover inline-flex cursor-pointer items-center gap-1.5 !rounded-full px-4 py-2 text-xs font-semibold text-[var(--semruk-text)]"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            Yeni Liste
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAddShortcutOpen((v) => !v);
              setIsCreatePlaylistOpen(false);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F4F2EC] px-4 py-2 text-xs font-semibold text-[#08080B] transition-opacity hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            Kısayol Ekle
          </button>
        </div>
      </div>

      {/* Create Playlist Drawer */}
      <AnimatePresence>
        {isCreatePlaylistOpen && (
          <motion.form
            onSubmit={handleCreatePlaylist}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="semruk-card overflow-hidden p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold text-[#8E8C86]">
                Yeni Çalma Listesi Oluştur
              </p>
              <button
                type="button"
                onClick={() => setIsCreatePlaylistOpen(false)}
                className="cursor-pointer text-[#8E8C86] hover:text-[#F4F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="Liste adı..."
                className="h-10 rounded-xl border border-[#26262C] bg-[#0E0E10] px-3 text-xs text-[#F4F2EC] placeholder:text-[#8E8C86] focus:border-[#3A3A42] focus:outline-none"
              />
              <input
                type="text"
                value={newListDesc}
                onChange={(e) => setNewListDesc(e.target.value)}
                placeholder="Açıklama (isteğe bağlı)"
                className="h-10 rounded-xl border border-[#26262C] bg-[#0E0E10] px-3 text-xs text-[#F4F2EC] placeholder:text-[#8E8C86] focus:border-[#3A3A42] focus:outline-none"
              />
              <button
                type="submit"
                disabled={creating || !newListName.trim()}
                className="h-10 cursor-pointer rounded-xl bg-[#F4F2EC] px-4 text-xs font-bold text-[#0E0E10] transition-opacity hover:opacity-90 disabled:opacity-45"
              >
                {creating ? "Oluşturuluyor..." : "Oluştur"}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Quick Shortcut Picker Drawer */}
      <AnimatePresence>
        {isAddShortcutOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="semruk-card overflow-hidden p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-semibold text-[#8E8C86]">
                Kitaplık Kısayollarına Sabitle (Playlist, Albüm veya Şarkı)
              </p>
              <button
                type="button"
                onClick={() => setIsAddShortcutOpen(false)}
                className="cursor-pointer text-[#8E8C86] hover:text-[#F4F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.slice(0, 6).map((pl) => {
                const pinned = shortcuts.some(
                  (s) => s.kind === "playlist" && s.targetId === pl.id,
                );
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() =>
                      toggleShortcut({ kind: "playlist", targetId: pl.id })
                    }
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#26262C] bg-[#0E0E10] p-2 text-left transition-colors hover:border-[#3A3A42]"
                  >
                    <CoverSquare
                      src={pl.coverUrl}
                      alt={pl.title}
                      size={36}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#F4F2EC]">
                        {pl.title}
                      </p>
                      <p className="text-[11px] text-[#8E8C86]">
                        {pl.type === "album" ? "Albüm" : "Liste"}
                      </p>
                    </div>
                    <Pin
                      className={
                        pinned
                          ? "h-3.5 w-3.5 shrink-0 fill-current text-[#F4F2EC]"
                          : "h-3.5 w-3.5 shrink-0 text-[#8E8C86]"
                      }
                    />
                  </button>
                );
              })}
              {tracks.slice(0, 6).map((trk) => {
                const pinned = shortcuts.some(
                  (s) => s.kind === "track" && s.targetId === trk.id,
                );
                return (
                  <button
                    key={trk.id}
                    type="button"
                    onClick={() =>
                      toggleShortcut({ kind: "track", targetId: trk.id })
                    }
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#26262C] bg-[#0E0E10] p-2 text-left transition-colors hover:border-[#3A3A42]"
                  >
                    <CoverSquare
                      src={trk.coverUrl}
                      alt={trk.title}
                      size={36}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#F4F2EC]">
                        {trk.title}
                      </p>
                      <p className="truncate text-[11px] text-[#8E8C86]">
                        {trk.artist}
                      </p>
                    </div>
                    <Pin
                      className={
                        pinned
                          ? "h-3.5 w-3.5 shrink-0 fill-current text-[#F4F2EC]"
                          : "h-3.5 w-3.5 shrink-0 text-[#8E8C86]"
                      }
                    />
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Pinned Shortcuts Board */}
      <section>
        <div className="mb-3 flex items-center gap-2">
          <Pin className="h-4 w-4 text-[#8E8C86]" />
          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F4F2EC]">
            Kısayollarım ({shortcuts.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shortcuts.map((sc, idx) => (
            <motion.div
              key={sc.id}
              layout
              onClick={() =>
                sc.kind === "playlist"
                  ? openPlaylist(sc.targetId)
                  : playTrack(sc.targetId)
              }
              className="semruk-card semruk-card-hover group flex cursor-pointer items-center gap-3.5 p-3"
            >
              <CoverSquare
                src={sc.coverUrl}
                alt={sc.title}
                size={52}
                rounded="rounded-xl"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#F4F2EC]">
                  {sc.title}
                </p>
                <p className="truncate text-xs text-[#8E8C86]">{sc.subtitle}</p>
              </div>
              <div
                className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                onClick={(e) => e.stopPropagation()}
              >
                {idx > 0 && (
                  <button
                    type="button"
                    onClick={() => moveShortcut(sc.id, "prev")}
                    title="Sola Taşı"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8E8C86] hover:bg-[#24242B] hover:text-[#F4F2EC]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                )}
                {idx < shortcuts.length - 1 && (
                  <button
                    type="button"
                    onClick={() => moveShortcut(sc.id, "next")}
                    title="Sağa Taşı"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8E8C86] hover:bg-[#24242B] hover:text-[#F4F2EC]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => removeShortcut(sc.id)}
                  title="Kısayoldan Kaldır"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#8E8C86] hover:bg-[#24242B] hover:text-[#F4F2EC]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Playlists & Liked Songs */}
      <section>
        <h2 className="mb-3.5 text-[18px] font-semibold tracking-[-0.02em] text-[#F4F2EC]">
          Çalma Listelerin &amp; Albümler
        </h2>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {/* Liked Songs Card -> opens full PlaylistView */}
          <div
            onClick={() => openPlaylist(LIKED_PLAYLIST_ID)}
            className="semruk-card semruk-card-hover group flex cursor-pointer flex-col justify-between p-4"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)] text-[var(--semruk-text)]">
              <Heart className="h-5 w-5 fill-current" />
            </div>
            <div className="mt-6">
              <p className="text-sm font-bold text-[var(--semruk-text)]">
                Beğenilen Şarkılar
              </p>
              <p className="mt-0.5 text-xs text-[var(--semruk-muted)]">
                {likedVirtualPlaylist.trackIds.length} parça
              </p>
            </div>
          </div>

          {playlists.map((pl) => (
            <div
              key={pl.id}
              onClick={() => openPlaylist(pl.id)}
              className="semruk-card semruk-card-hover group cursor-pointer p-3"
            >
              <div className="relative aspect-square overflow-hidden rounded-[var(--semruk-radius-sm)] border border-[var(--semruk-border)] bg-[var(--semruk-surface-2)]">
                <img
                  src={pl.coverUrl}
                  alt={pl.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div className="absolute bottom-2 right-2 flex h-9 w-9 translate-y-1 items-center justify-center rounded-full bg-[#F4F2EC] text-[#08080B] opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                </div>
              </div>
              <p className="mt-3 truncate text-sm font-semibold text-[var(--semruk-text)]">
                {pl.title}
              </p>
              <p className="mt-0.5 truncate text-xs text-[var(--semruk-muted)]">
                {pl.trackIds.length > 0 ? `${pl.trackIds.length} parça • ` : ""}
                {pl.type === "album" ? "Albüm" : pl.owner}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
