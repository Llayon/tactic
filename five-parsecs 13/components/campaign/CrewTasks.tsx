
import React, { useMemo } from 'react';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useTranslation } from '../../i18n';
import useGameStore from '../../store';
import { TaskType, Character } from '../../types';
import { Handshake, Search, Dumbbell, HeartPulse, UserRound, Briefcase, UserPlus, Map as MapIcon, Footprints, Wrench, Shield, UserX, CheckSquare } from 'lucide-react';

const TASKS: { id: TaskType, icon: React.ReactNode }[] = [
  { id: 'search_rumors', icon: <Search size={16} /> },
  { id: 'explore', icon: <MapIcon size={16} /> },
  { id: 'trade', icon: <Handshake size={16} /> },
  { id: 'train', icon: <Dumbbell size={16} /> },
  { id: 'heal', icon: <HeartPulse size={16} /> },
  { id: 'repair', icon: <Wrench size={16} /> },
  { id: 'find_patron', icon: <Briefcase size={16} /> },
  { id: 'recruit', icon: <UserPlus size={16} /> },
  { id: 'track_rival', icon: <Footprints size={16} /> },
  { id: 'decoy_rival', icon: <Shield size={16} /> },
];

const CrewTasks: React.FC = () => {
  const { t } = useTranslation();
  const crew = useGameStore(state => state.crew);
  const campaign = useGameStore(state => state.campaign);
  const { assignTask, resolveCrewTasks } = useGameStore(state => state.actions);

  const unavailableMembers = useMemo(() => crew?.members.filter(m => m.isUnavailableForTasks || m.justRecovered) || [], [crew]);
  const idleMembers = useMemo(() => crew?.members.filter(m => m.task === 'idle' && !m.isUnavailableForTasks && !m.justRecovered) || [], [crew]);
  const hasPendingTasks = useMemo(() => crew?.members.some(m => m.task !== 'idle') || false, [crew]);

  const assignedMembers = useMemo(() => {
    const assignments = new Map<TaskType, Character[]>();
    const allTaskTypes: TaskType[] = ['search_rumors', 'trade', 'train', 'heal', 'find_patron', 'recruit', 'explore', 'track_rival', 'repair', 'decoy_rival'];
    allTaskTypes.forEach(task => assignments.set(task, []));
    
    crew?.members.forEach(m => {
      if (m.task !== 'idle' && assignments.has(m.task)) {
        assignments.get(m.task)?.push(m);
      }
    });
    return assignments;
  }, [crew]);

  return (
    <Card>
      <h3 className="text-2xl font-bold mb-4 font-orbitron">{t('dashboard.crewAssignments.title')}</h3>
      
      {campaign?.tasksFinalized ? (
        <div className="p-4 bg-slate-900/50 rounded-md text-center text-green-400">
            <CheckSquare className="mx-auto mb-2" />
            <p className="font-semibold">{t('dashboard.crewAssignments.tasksFinalized')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Assigned Members */}
          {TASKS.map(({ id, icon }) => {
            const members = assignedMembers.get(id) || [];
            if (members.length === 0) return null;
            return (
              <div key={id}>
                <h4 className="font-bold text-cyan-400 flex items-center gap-2 mb-2">
                  {icon}
                  {t(`tasks.${id}`)}
                </h4>
                <ul className="space-y-2 pl-4">
                  {members.map(char => (
                    <li key={char.id} className="flex items-center justify-between bg-slate-800/60 p-2 rounded-md">
                      <span className="text-slate-300">{char.name}</span>
                      <button 
                        onClick={() => assignTask(char.id, 'idle')}
                        className="text-xs text-slate-400 hover:text-red-400 transition-colors"
                        aria-label={`Unassign ${char.name}`}
                      >
                        X
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          
          {/* Unassigned Members */}
          {idleMembers.length > 0 && (
            <div>
              <h4 className="font-bold text-slate-300 flex items-center gap-2 mb-2">
                  <UserRound size={16} />
                  {t('dashboard.crewAssignments.unassigned')}
              </h4>
              <div className="space-y-2">
                {idleMembers.map(char => (
                  <div key={char.id} className="flex items-center gap-4 p-2 bg-slate-900/50 rounded-md">
                    <span className="flex-1 text-slate-200">{char.name}</span>
                    <select
                      value={char.task}
                      onChange={(e) => assignTask(char.id, e.target.value as TaskType)}
                      className="bg-slate-700 border border-slate-600 rounded-md py-1 px-2 text-white text-sm focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500"
                      aria-label={`Assign task for ${char.name}`}
                    >
                      <option value="idle">{t('dashboard.crewAssignments.selectTask')}</option>
                      {TASKS.map(task => {
                        const assignedCount = assignedMembers.get(task.id)?.length || 0;
                        const isFull = assignedCount >= 2;
                        return (
                          <option 
                            key={task.id} 
                            value={task.id}
                            disabled={isFull || (char.injuries.length > 0 && task.id !== 'heal')}
                          >
                            {t(`tasks.${task.id}`)} ({assignedCount}/2)
                          </option>
                        );
                      })}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {hasPendingTasks && (
            <div className="text-center pt-4 border-t border-slate-700/50">
                <Button onClick={resolveCrewTasks} variant="primary">
                    <CheckSquare size={18} /> {t('buttons.finalizeAssignments')}
                </Button>
            </div>
          )}
        </div>
      )}

      {/* Unavailable Members List (shown regardless of finalized state) */}
      {unavailableMembers.length > 0 && (
        <div className="mt-6">
          <h4 className="font-bold text-slate-400 flex items-center gap-2 mb-2">
              <UserX size={16} />
              {t('dashboard.crewAssignments.unavailable')}
          </h4>
          <ul className="space-y-1 pl-4">
              {unavailableMembers.map(char => (
                  <li key={char.id} className="text-sm text-slate-500 italic">
                      {char.name} ({char.isUnavailableForTasks ? t('dashboard.crewAssignments.disgruntled') : t('dashboard.crewAssignments.recovering')})
                  </li>
              ))}
          </ul>
        </div>
      )}

    </Card>
  );
};

export default CrewTasks;
