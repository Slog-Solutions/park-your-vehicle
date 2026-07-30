import React from 'react';
import { PlayCircle, ExternalLink, Video } from 'lucide-react';

interface Replay {
  id: string;
  user: string;
  browser: string;
  device: string;
  duration: string;
  timestamp: string;
  url: string;
}

interface ReplayListProps {
  replays: Replay[];
}

export const ReplayList: React.FC<ReplayListProps> = ({ replays }) => {
  const firstReplay = replays[0];
  const projectId = firstReplay ? firstReplay.url.split('/project/')[1]?.split('/')[0] : 'your_project_id_value';
  const posthogReplaysUrl = `https://us.posthog.com/project/${projectId}/replay`;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-4 gap-2 border-b border-slate-100 pb-3">
        <h3 className="text-base font-bold text-slate-800 flex items-center">
          <Video className="w-5 h-5 mr-2 text-purple-600" />
          PostHog Cloud Session Recording Logs
        </h3>
        <a
          href={posthogReplaysUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 px-3.5 py-2 rounded-lg transition-colors shadow-sm"
        >
          <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
          View Session Recordings in PostHog
        </a>
      </div>

      {replays.length === 0 ? (
        <div className="text-center py-12 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
          <p className="text-sm font-semibold text-slate-500 mb-3">
            No direct session recordings metadata fetched from PostHog API.
          </p>
          <a
            href={posthogReplaysUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 px-4 py-2.5 rounded-lg transition-colors shadow-sm"
          >
            <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
            Open Session Recordings in PostHog
          </a>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">
                <th className="pb-3 pl-3">Session User</th>
                <th className="pb-3">Browser / Platform</th>
                <th className="pb-3">Recording Length</th>
                <th className="pb-3">Captured</th>
                <th className="pb-3 text-right pr-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {replays.map((replay, idx) => (
                <tr key={idx} className="border-b border-slate-50 hover:bg-slate-50 transition-colors text-sm text-slate-700">
                  <td className="py-3 pl-3">
                    <div className="flex items-center space-x-2">
                      <PlayCircle className="w-5 h-5 text-indigo-500 shrink-0" />
                      <div>
                        <p className="font-semibold text-slate-800">{replay.user}</p>
                        <p className="text-xs text-slate-400 font-mono">ID: {replay.id}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3">
                    <span className="text-slate-600 font-semibold">{replay.browser}</span>
                    <span className="text-xs text-slate-400 block">{replay.device}</span>
                  </td>
                  <td className="py-3 font-semibold text-slate-700">{replay.duration}</td>
                  <td className="py-3 text-xs text-slate-400">
                    {new Date(replay.timestamp).toLocaleDateString()} {new Date(replay.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="py-3 text-right pr-3">
                    <a
                      href={replay.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 px-3 py-1.5 rounded-lg border border-purple-200 transition-colors"
                    >
                      Open in PostHog
                      <ExternalLink className="w-3.5 h-3.5 ml-1" />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
