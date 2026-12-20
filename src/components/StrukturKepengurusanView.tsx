import React, { useMemo } from 'react';
import { Printer, Users } from 'lucide-react';
import type { BoardMember, MosqueProfile } from '../types/mosque';
import { escapeHtml, openPrintTab } from '../utils/printHelper';

interface StrukturKepengurusanViewProps {
  profile: MosqueProfile;
  members: BoardMember[];
  onGoToPengurus: () => void;
}

const TIER_META: Record<number, { title: string; subtitle: string }> = {
  1: { title: 'Dewan Pelindung & Penasihat', subtitle: 'Pengarah Kebijakan & Pembina' },
  2: { title: 'Ketua Takmir', subtitle: 'Pimpinan Umum Kemakmuran Masjid' },
  3: { title: 'Wakil Ketua Takmir', subtitle: 'Koordinator Pelaksanaan Bidang' },
  4: { title: 'Sekretaris & Bendahara', subtitle: 'Administrasi & Pengelolaan Keuangan' },
  5: { title: 'Seksi-Seksi & Bidang Pelaksana', subtitle: 'Operasional Kemakmuran Masjid' },
};

export const StrukturKepengurusanView: React.FC<StrukturKepengurusanViewProps> = ({
  profile,
  members,
  onGoToPengurus,
}) => {
  const tiers = useMemo(() => {
    const grouped: Record<number, BoardMember[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    const sorted = [...members].sort((a, b) => a.orderIndex - b.orderIndex);
    for (const m of sorted) {
      const t = m.tier >= 1 && m.tier <= 5 ? m.tier : 5;
      grouped[t].push(m);
    }
    return [1, 2, 3, 4, 5].filter((t) => grouped[t].length > 0).map((t) => ({
      tier: t,
      meta: TIER_META[t],
      items: grouped[t],
    }));
  }, [members]);

  const handlePrint = async () => {
    const tiersHtml = tiers
      .map(
        (group) => `
        <div class="org-tier">
          <div class="org-tier-label">${escapeHtml(group.meta.title)}</div>
          <div class="org-nodes">
            ${group.items
              .map(
                (member) => `
                <div class="org-node ${member.tier <= 2 ? 'org-node-top' : ''}">
                  <div class="org-role">${escapeHtml(member.roleTitle)}</div>
                  <div class="org-name">${escapeHtml(member.name)}</div>
                  <div class="org-sec">${escapeHtml(member.section)}${
                    member.period ? ` · ${escapeHtml(member.period)}` : ''
                  }</div>
                </div>
              `,
              )
              .join('')}
          </div>
        </div>
      `,
      )
      .join('');

    await openPrintTab({
      profile,
      documentTitle: 'Struktur Kepengurusan Takmir Masjid',
      subtitle: 'Bagan Organisasi Kemakmuran Masjid (Tersusun Otomatis)',
      landscape: true,
      bodyHtml:
        tiersHtml ||
        '<p class="text-center">Belum ada data pengurus untuk ditampilkan dalam bagan.</p>',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-stone-900">
            Struktur Kepengurusan (Bagan Otomatis)
          </h2>
          <p className="text-sm text-stone-600 mt-1">
            Bagan organisasi ini tersusun otomatis berdasarkan tingkat jabatan pada menu Pengurus.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onGoToPengurus}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            <span>Kelola Pengurus</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0F5132] hover:bg-[#0B3D25] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Bagan</span>
          </button>
        </div>
      </div>

      {/* Automatic Org Chart Canvas */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 sm:p-10 print-container overflow-x-auto">
        <div className="min-w-[680px] flex flex-col items-center">
          <div className="text-center mb-8">
            <div className="text-xs font-semibold tracking-wider uppercase text-[#0F5132]">
              Struktur Organisasi Takmir
            </div>
            <h3 className="font-display text-xl font-bold text-stone-900 mt-1">
              {profile.name}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">{profile.address}</p>
          </div>

          {tiers.length === 0 ? (
            <div className="py-12 text-center text-stone-500 text-sm">
              Belum ada data pengurus untuk ditampilkan dalam bagan.
            </div>
          ) : (
            <div className="w-full flex flex-col items-center">
              {tiers.map((group, groupIdx) => {
                const isFirst = groupIdx === 0;
                const isLast = groupIdx === tiers.length - 1;
                const count = group.items.length;

                return (
                  <div key={group.tier} className="w-full flex flex-col items-center">
                    {/* Incoming vertical connector from upper tier */}
                    {!isFirst && (
                      <div className="w-px h-7 bg-stone-300" aria-hidden="true" />
                    )}

                    {/* Tier label */}
                    <div className="mb-3 text-center">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        {group.meta.title}
                      </span>
                    </div>

                    {/* Horizontal distribution bar when multiple nodes */}
                    {count > 1 && (
                      <div className="relative w-full max-w-4xl flex justify-center mb-0">
                        <div
                          className="h-px bg-stone-300"
                          style={{
                            width:
                              count === 2
                                ? '48%'
                                : count === 3
                                  ? '66%'
                                  : '82%',
                          }}
                        />
                      </div>
                    )}

                    {/* Nodes Grid */}
                    <div
                      className={`w-full max-w-5xl grid gap-4 justify-items-center ${
                        count === 1
                          ? 'grid-cols-1'
                          : count === 2
                            ? 'grid-cols-2 max-w-2xl'
                            : count === 3
                              ? 'grid-cols-3 max-w-4xl'
                              : 'grid-cols-2 lg:grid-cols-4'
                      }`}
                    >
                      {group.items.map((member) => {
                        const isTopLeader = member.tier <= 2;
                        return (
                          <div
                            key={member.id}
                            className="w-full max-w-[260px] flex flex-col items-center"
                          >
                            {count > 1 && (
                              <div className="w-px h-4 bg-stone-300" aria-hidden="true" />
                            )}
                            <div
                              className={`w-full rounded-xl p-4 text-center transition-colors ${
                                isTopLeader
                                  ? 'bg-[#0F5132] text-white border border-[#0B3D25]'
                                  : member.tier === 3 || member.tier === 4
                                    ? 'bg-emerald-50/70 text-stone-900 border border-emerald-200'
                                    : 'bg-[#FAF9F5] text-stone-900 border border-stone-200'
                              }`}
                            >
                              <div
                                className={`text-[11px] font-semibold uppercase tracking-wide ${
                                  isTopLeader ? 'text-amber-200' : 'text-[#0F5132]'
                                }`}
                              >
                                {member.roleTitle}
                              </div>
                              <div
                                className={`font-semibold text-sm sm:text-[15px] mt-1 ${
                                  isTopLeader ? 'text-white' : 'text-stone-900'
                                }`}
                              >
                                {member.name}
                              </div>
                              <div
                                className={`text-xs mt-1 ${
                                  isTopLeader ? 'text-emerald-100/90' : 'text-stone-500'
                                }`}
                              >
                                {member.section}
                                {member.period ? ` · ${member.period}` : ''}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Outgoing vertical connector to next tier */}
                    {!isLast && (
                      <div className="w-px h-7 bg-stone-300 mt-1" aria-hidden="true" />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
