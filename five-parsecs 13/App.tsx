import React, { useEffect, lazy, Suspense, useState } from 'react';
import { Dna, Star, Loader } from 'lucide-react';
import { useTranslation } from './i18n';
import useGameStore from './store';

// Lazy load the main view components
const CrewCreator = lazy(() => import('@/components/CrewCreator'));
const CampaignDashboard = lazy(() => import('@/components/CampaignDashboard'));
const BattleView = lazy(() => import('@/components/battle/BattleView'));
const MultiplayerLobby = lazy(() => import('@/components/MultiplayerLobby'));
const PostBattleSequence = lazy(() => import('@/components/PostBattleSequence'));

const LoadingFallback = () => (
  <div className="flex justify-center items-center py-20" aria-label="Loading content...">
    <Loader className="w-12 h-12 text-cyan-400 animate-spin" />
  </div>
);


const App: React.FC = () => {
  const { t, language, setLanguage, availableLanguages } = useTranslation();
  
  const gameMode = useGameStore(state => state.gameMode);
  const crew = useGameStore(state => state.crew);
  const { setJoinIdAndRole, resetGame, setGameMode } = useGameStore(state => state.actions);
  
  const [isHydrated, setIsHydrated] = useState(false);

  // Handle store hydration to prevent race conditions on load
  useEffect(() => {
    const unsub = useGameStore.persist.onFinishHydration(() => {
      setIsHydrated(true);
    });
    if (useGameStore.persist.hasHydrated()) {
        setIsHydrated(true);
    }
    return () => {
      unsub();
    };
  }, []);

  // Handle initial game mode setup once store is hydrated
  useEffect(() => {
    if (!isHydrated) return;

    const urlParams = new URLSearchParams(window.location.search);
    const peerId = urlParams.get('join');

    const { crew: currentCrew, gameMode: currentGameMode } = useGameStore.getState();

    if (peerId) {
      // Guest is joining. Action handles logic for new vs returning guest.
      setJoinIdAndRole(peerId);
    } else if (currentCrew && currentGameMode === 'crew_creation') {
      // Not a guest, but a returning player with a saved game.
      setGameMode('dashboard');
    }
  }, [isHydrated, setJoinIdAndRole, setGameMode]);


  const renderContent = () => {
      // If the state is loading from storage and there's no crew yet,
      // it's better to show a loading indicator or nothing to prevent flashes of wrong content.
      // However, the current logic handles this gracefully by showing CrewCreator.
      if (gameMode === 'dashboard' && !crew) {
        return <CrewCreator />;
      }

      switch(gameMode) {
          case 'lobby':
              if (!crew) {
                  // This handles the case where a guest needs to create a crew first.
                  return <CrewCreator />;
              }
              return <MultiplayerLobby />;
          case 'battle':
             return <BattleView />
          case 'post_battle':
              return <PostBattleSequence />;
          case 'dashboard':
              return <CampaignDashboard />
          case 'crew_creation':
          default:
              return <CrewCreator />
      }
  }
  
  // Show a full-screen loader while waiting for hydration to avoid content flashes.
  if (!isHydrated) {
    return (
        <div className="min-h-screen bg-slate-900 text-slate-200 p-4 sm:p-6 lg:p-8 flex items-center justify-center">
            <LoadingFallback />
        </div>
    );
  }


  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        <header className="flex justify-between items-center mb-6 pb-4 border-b border-cyan-400/20">
            <div className="flex items-center gap-3">
                <Star className="w-8 h-8 text-cyan-400" />
                <h1 className="text-2xl sm:text-3xl font-bold text-cyan-400 font-orbitron">
                    {t('app.title')}
                </h1>
            </div>
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                    <span className="text-sm text-slate-400">{t('app.language')}:</span>
                    {availableLanguages.map(lang => (
                        <button 
                            key={lang}
                            onClick={() => setLanguage(lang)}
                            className={`px-3 py-1 text-sm font-bold uppercase rounded-md transition-colors ${language === lang ? 'bg-cyan-600 text-white' : 'bg-slate-700 hover:bg-slate-600'}`}
                        >
                            {lang}
                        </button>
                    ))}
                </div>
                {(gameMode !== 'crew_creation') && (
                  <button
                    onClick={resetGame}
                    className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-md transition-colors duration-300 flex items-center gap-2"
                    title={t('app.newGame')}
                  >
                    <Dna size={18} />
                    <span className="hidden sm:inline">{t('app.newGame')}</span>
                  </button>
                )}
            </div>
        </header>
        <main>
          <Suspense fallback={<LoadingFallback />}>
            {renderContent()}
          </Suspense>
        </main>
      </div>
       <footer className="text-center mt-12 text-slate-500 text-sm">
        <p>{t('app.inspiredBy')}</p>
      </footer>
    </div>
  );
};

export default App;