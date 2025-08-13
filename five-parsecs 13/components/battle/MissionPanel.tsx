import React from 'react';
import { Mission } from '../../types';
import { useTranslation } from '../../i18n';
import Card from '../ui/Card';
import { Trophy, CircleDotDashed, ShieldCheck, Search, Users, ShieldQuestion } from 'lucide-react';

interface MissionPanelProps {
  mission: Mission;
}

const MissionPanel: React.FC<MissionPanelProps> = ({ mission }) => {
    const { t } = useTranslation();

    const renderProgress = () => {
        switch(mission.type) {
            case 'Patrol':
                const visited = mission.patrolPoints?.filter(p => p.visited).length || 0;
                const total = mission.patrolPoints?.length || 0;
                return <span className="text-amber-400 font-bold">{t('missions.progress.patrol', { visited, total })}</span>;
            case 'Secure':
                return <span className="text-amber-400 font-bold">{t('missions.progress.secure', { current: mission.secureRoundsCompleted || 0, total: 2 })}</span>;
            case 'Move Through':
                return <span className="text-amber-400 font-bold">{t('missions.progress.move_through', { current: mission.crewMembersExited || 0, total: 2 })}</span>;
            default:
                return null;
        }
    };
    
    const Icon = () => {
        switch(mission.type) {
            case 'Access': return <CircleDotDashed className="text-cyan-400" />;
            case 'Acquire': return <Trophy className="text-amber-400" />;
            case 'Deliver': return <Trophy className="text-amber-400" />;
            case 'Defend': return <ShieldCheck className="text-green-400" />;
            case 'Fight Off': return <ShieldCheck className="text-green-400" />;
            case 'Eliminate': return <Trophy className="text-red-400" />;
            case 'Protect': return <Users className="text-blue-400" />;
            case 'Search': return <Search className="text-yellow-400" />;
            default: return <ShieldQuestion className="text-slate-400" />;
        }
    }

    return (
        <Card className="bg-slate-900/40 border border-slate-700/50 mb-4">
            <div className="flex items-start gap-4">
                <div className="flex-shrink-0 pt-1">
                    <Icon />
                </div>
                <div>
                    <h4 className="font-bold text-cyan-300 font-orbitron">{t(mission.titleKey)}</h4>
                    <p className="text-sm text-slate-300 mt-1">{t(mission.descriptionKey)}</p>
                    <div className="mt-2 text-sm">{renderProgress()}</div>
                </div>
            </div>
        </Card>
    );
};

export default MissionPanel;
