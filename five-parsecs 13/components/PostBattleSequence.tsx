import React, { useState } from 'react';
import { useTranslation } from '../i18n';
import useGameStore from '../store';
import Card from './ui/Card';
import Button from './ui/Button';
import { ChevronRight, ChevronsRight, Award, HeartCrack, TrendingUp, BookOpen } from 'lucide-react';

const PostBattleSequence: React.FC = () => {
    const [step, setStep] = useState(0);
    const { t } = useTranslation();
    const { finalizeBattleResults } = useGameStore(state => state.actions);
    const battle = useGameStore(state => state.battle);

    if (!battle) {
        // This can happen if the page is reloaded in this state.
        // A robust solution would handle this, but for now, we'll just go back to the dashboard.
        finalizeBattleResults();
        return null;
    }

    const outcome = battle.mission.status;

    const steps = [
        { key: 'payment', titleKey: 'postBattle.paymentTitle', icon: <Award size={24} /> },
        { key: 'injuries', titleKey: 'postBattle.injuriesTitle', icon: <HeartCrack size={24} /> },
        { key: 'experience', titleKey: 'postBattle.experienceTitle', icon: <TrendingUp size={24} /> },
        { key: 'events', titleKey: 'postBattle.eventsTitle', icon: <BookOpen size={24} /> },
    ];

    const currentStep = steps[step];

    const handleNext = () => {
        if (step < steps.length - 1) {
            setStep(s => s + 1);
        } else {
            finalizeBattleResults();
        }
    };

    const renderStepContent = () => {
        // For now, these are just placeholders.
        // The actual logic will be implemented in later phases as per user's plan.
        switch(currentStep.key) {
            case 'payment':
                return <p className="text-slate-400">{t('postBattle.paymentDesc', { outcome: outcome })}</p>;
            case 'injuries':
                return <p className="text-slate-400">{t('postBattle.injuriesDesc')}</p>;
            case 'experience':
                 return <p className="text-slate-400">{t('postBattle.experienceDesc')}</p>;
            case 'events':
                 return <p className="text-slate-400">{t('postBattle.eventsDesc')}</p>;
            default:
                return null;
        }
    }

    return (
        <div className="max-w-3xl mx-auto">
            <Card>
                <h2 className="text-3xl font-bold font-orbitron text-center mb-2 text-cyan-300">
                    {t('postBattle.title')}
                </h2>
                <p className={`text-center font-bold text-lg mb-6 ${outcome === 'success' ? 'text-green-400' : 'text-red-500'}`}>
                    {outcome === 'success' ? t('battle.victory') : t('battle.defeat')}
                </p>
                
                {/* Progress Bar */}
                <div className="flex justify-between items-center mb-8">
                    {steps.map((s, index) => (
                        <React.Fragment key={s.key}>
                            <div className="flex flex-col items-center text-center w-20">
                                <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-colors duration-500 ${step >= index ? 'bg-cyan-600 border-cyan-400' : 'bg-slate-700 border-slate-600'}`}>
                                    {s.icon}
                                </div>
                                <p className={`mt-2 text-xs font-bold uppercase transition-colors duration-500 ${step >= index ? 'text-cyan-400' : 'text-slate-500'}`}>
                                    {t(s.titleKey)}
                                </p>
                            </div>
                            {index < steps.length - 1 && (
                                <div className={`flex-1 h-1 mx-2 rounded-full transition-colors duration-500 ${step > index ? 'bg-cyan-500' : 'bg-slate-700'}`} />
                            )}
                        </React.Fragment>
                    ))}
                </div>

                <Card className="bg-slate-900/50 min-h-[150px] flex items-center justify-center">
                    <div className="text-center">
                        <h3 className="text-xl font-bold font-orbitron text-cyan-400 mb-4">{t(currentStep.titleKey)}</h3>
                        {renderStepContent()}
                    </div>
                </Card>

                <div className="mt-8 text-center">
                    <Button onClick={handleNext} variant="primary" className="py-3 px-6 text-lg">
                        {step < steps.length - 1 ? t('postBattle.next') : t('postBattle.finish')}
                        {step < steps.length - 1 ? <ChevronRight size={20} /> : <ChevronsRight size={20} />}
                    </Button>
                </div>
            </Card>
        </div>
    );
};

export default PostBattleSequence;
