
import React from 'react';
import Card from './ui/Card';
import CharacterCard from './CharacterCard';
import { Users, CalendarPlus, Target, Briefcase, Search } from 'lucide-react';
import Button from './ui/Button';
import { useTranslation } from '../i18n';
import useGameStore from '../store';
import UpkeepPanel from './campaign/UpkeepPanel';
import CrewTasks from './campaign/CrewTasks';
import JobBoard from './campaign/JobBoard';
import ActiveMissionCard from './campaign/ActiveMissionCard';
import Tooltip from './ui/Tooltip';
import QuestAndRumorPanel from './campaign/QuestAndRumorPanel';

const CampaignDashboard: React.FC = () => {
  const { t } = useTranslation();
  const crew = useGameStore(state => state.crew);
  const campaign = useGameStore(state => state.campaign);
  const { startMultiplayer, startNewCampaignTurn, startBattle } = useGameStore(state => state.actions);
  
  if (!crew || !campaign) {
    return null;
  }
  
  if (campaign.campaignPhase === 'upkeep') {
    return <UpkeepPanel />;
  }
  
  const handleStartMission = () => {
    if (!campaign.activeMission) return;
    
    let enemyCountModifier = 0;
    let hasVip = false;

    if (campaign.activeMission.benefit?.id === 'security_team') enemyCountModifier -= 1;
    if (campaign.activeMission.hazard?.id === 'dangerous_job') enemyCountModifier += 1;
    if (campaign.activeMission.hazard?.id === 'low_priority') enemyCountModifier -= 1;
    if (campaign.activeMission.hazard?.id === 'vip') hasVip = true;
    
    startBattle({ 
      missionType: campaign.activeMission.missionType, 
      enemyCountModifier, 
      hasVip 
    });
  }
  
  const actionsDisabled = !campaign.tasksFinalized;
  const actionsTooltip = actionsDisabled ? t('tooltips.actions.finalizeTasksFirst') : '';

  // This is the 'actions' phase UI
  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-bold mb-4 font-orbitron text-cyan-300">{crew.name}</h2>
        <Card className="grid grid-cols-2 md:grid-cols-5 gap-4 text-center">
            <div className="p-2">
                <h3 className="text-sm text-slate-400 uppercase tracking-wider">{t('dashboard.campaignTurn')}</h3>
                <p className="text-3xl font-bold text-cyan-400">{campaign.turn}</p>
            </div>
            <div className="p-2">
                <h3 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.storyPoints')}</h3>
                <p className="text-3xl font-bold text-cyan-400">{campaign.storyPoints}</p>
            </div>
            <div className="p-2">
                <h3 className="text-sm text-slate-400 uppercase tracking-wider">{t('crewCreator.startingCredits')}</h3>
                <p className="text-3xl font-bold text-cyan-400">{campaign.credits}</p>
            </div>
             <div className="p-2">
                <h3 className="text-sm text-slate-400 uppercase tracking-wider">{t('dashboard.debt')}</h3>
                <p className="text-3xl font-bold text-red-400">{campaign.debt}</p>
            </div>
            {campaign.ship && (
                <div className="p-2">
                    <h3 className="text-sm text-slate-400 uppercase tracking-wider">{t('dashboard.shipHull')}</h3>
                    <p className="text-3xl font-bold text-cyan-400">{campaign.ship.hull}/{campaign.ship.maxHull}</p>
                </div>
            )}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        {/* Left column for roster and tasks */}
        <div className="lg:col-span-3 space-y-6">
          <div>
            <h3 className="text-2xl font-bold mb-4 font-orbitron">{t('dashboard.rosterTitle')}</h3>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {crew.members.map((char) => (
                <CharacterCard key={char.id} character={char} />
              ))}
            </div>
          </div>
          <CrewTasks />
        </div>

        {/* Right column for jobs and other actions */}
        <div className="lg:col-span-2 space-y-6">
          {campaign.activeMission ? <ActiveMissionCard mission={campaign.activeMission} /> : <JobBoard />}
          <QuestAndRumorPanel />
          <Card>
            <h3 className="text-2xl font-bold mb-4 font-orbitron">{t('dashboard.otherActions')}</h3>
            <div className="flex flex-col gap-4">
              <Tooltip content={actionsTooltip}>
                {campaign.activeMission ? (
                    <Button onClick={handleStartMission} variant="primary" className="py-3 w-full" disabled={actionsDisabled}>
                        <Briefcase size={20} />
                        <span>{t('buttons.startPatronJob')}</span>
                    </Button>
                ) : (
                    <Button onClick={() => startBattle()} variant="primary" className="py-3 w-full" disabled={actionsDisabled}>
                        <Search size={20} />
                        <span>{t('buttons.findOpportunity')}</span>
                    </Button>
                )}
              </Tooltip>
              {campaign.locatedRivalId && (
                <Tooltip content={actionsTooltip}>
                  <Button onClick={() => startBattle({ missionType: 'Eliminate' })} variant="danger" className="py-3 w-full" disabled={actionsDisabled}>
                      <Target size={20} />
                      <span>{t('buttons.confrontRival')}</span>
                  </Button>
                </Tooltip>
              )}
              <Tooltip content={actionsTooltip}>
                <Button onClick={startMultiplayer} variant="secondary" className="py-3 w-full" disabled={actionsDisabled}>
                    <Users size={20} />
                    <span>{t('buttons.playWithFriend')}</span>
                </Button>
              </Tooltip>
              <Tooltip content={actionsTooltip}>
                <Button onClick={startNewCampaignTurn} variant="secondary" className="py-3 w-full" disabled={actionsDisabled}>
                    <CalendarPlus size={20} />
                    <span>{t('buttons.advanceTurn')}</span>
                </Button>
              </Tooltip>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default CampaignDashboard;