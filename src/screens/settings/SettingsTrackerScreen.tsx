import { useState } from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { Provider, Switch } from 'react-native-paper';

import { getTracker, useTheme, useTracker } from '@hooks/persisted';
import { Appbar, ConfirmationDialog, List, SafeAreaView } from '@components';
import { TrackerSettingsScreenProps } from '@navigators/types';
import { getString } from '@i18n/translations';
import TrackerLoginDialog from './components/TrackerLoginDialog';
import { authenticateWithCredentials as mangaUpdatesAuth } from '@services/Trackers/mangaUpdates';
import { authenticateWithCredentials as kitsuAuth } from '@services/Trackers/kitsu';
import { authenticateWithCredentials as azitAuth } from '@services/Trackers/azit';
import {
  flushQueue,
  getAzitAuth,
  getQueue,
  isAutoLinkOn,
  setAutoLink,
} from '@services/Trackers/azitSync';
import { showToast } from '@utils/showToast';

const TrackerLogo = ({ source }: { source: ImageSourcePropType }) => (
  <Image source={source} style={styles.trackerLogo} fadeDuration={0} />
);

const aniListLogo = (
  <TrackerLogo source={require('../../../assets/anilist.png')} />
);
const myAnimeListLogo = (
  <TrackerLogo source={require('../../../assets/mal.png')} />
);
const mangaUpdatesLogo = (
  <TrackerLogo source={require('../../../assets/mangaupdates.png')} />
);
const kitsuLogo = <TrackerLogo source={require('../../../assets/kitsu.png')} />;

const azitLogo = <TrackerLogo source={require('../../../assets/azit.png')} />;

const TrackerScreen = ({ navigation }: TrackerSettingsScreenProps) => {
  const theme = useTheme();
  const { isTrackerAuthenticated, setTracker, removeTracker, getTrackerAuth } =
    useTracker();
  const [azitAutoLink, setAzitAutoLink] = useState(isAutoLinkOn());
  const [azitQueued, setAzitQueued] = useState(getQueue().length);

  // Tracker Modal for logout confirmation
  const [logoutTrackerName, setLogoutTrackerName] = useState<string>('');
  const [visible, setVisible] = useState(false);
  const showModal = (trackerName: string) => {
    setLogoutTrackerName(trackerName);
    setVisible(true);
  };
  const hideModal = () => {
    setVisible(false);
    setLogoutTrackerName('');
  };

  // Credential-based Login Dialog (MangaUpdates, Kitsu)
  const [credentialLoginTracker, setCredentialLoginTracker] = useState<
    'MangaUpdates' | 'Kitsu' | 'Azit' | null
  >(null);
  const showCredentialLogin = (tracker: 'MangaUpdates' | 'Kitsu' | 'Azit') =>
    setCredentialLoginTracker(tracker);
  const hideCredentialLogin = () => setCredentialLoginTracker(null);

  const handleCredentialLogin = async (username: string, password: string) => {
    if (!credentialLoginTracker) {
      return;
    }

    try {
      let auth;
      if (credentialLoginTracker === 'MangaUpdates') {
        auth = await mangaUpdatesAuth(username, password);
      } else if (credentialLoginTracker === 'Kitsu') {
        auth = await kitsuAuth(username, password);
      } else if (credentialLoginTracker === 'Azit') {
        // The site's address and a device token (Azit -> Settings -> Devices, type LNReader).
        auth = await azitAuth(username, password);
      } else {
        throw new Error('Unknown tracker');
      }

      setTracker(credentialLoginTracker, auth);
      hideCredentialLogin();
      showToast(`Successfully logged in to ${credentialLoginTracker}`);
    } catch (error) {
      if (error instanceof Error) {
        throw error; /* Let the dialog handle the error display */
      }
      throw new Error(`Failed to authenticate with ${credentialLoginTracker}`);
    }
  };

  // oxlint-disable-next-line react/purity
  const now = Date.now();
  return (
    <SafeAreaView excludeTop>
      <Provider>
        <Appbar
          mode="small"
          title={getString('tracking')}
          handleGoBack={() => navigation.goBack()}
          theme={theme}
        />
        <View
          style={[
            { backgroundColor: theme.background },
            styles.flex1,
            styles.screenPadding,
          ]}
        >
          <List.Section>
            <List.SubHeader theme={theme}>
              {getString('trackingScreen.services')}
            </List.SubHeader>
            <List.Item
              title="AniList"
              left={aniListLogo}
              right={isTrackerAuthenticated('AniList') ? 'check' : undefined}
              onPress={async () => {
                if (isTrackerAuthenticated('AniList')) {
                  showModal('AniList');
                } else {
                  const auth = await getTracker('AniList').authenticate();
                  if (auth) {
                    setTracker('AniList', auth);
                  }
                }
              }}
              theme={theme}
            />
            <List.Item
              title="MyAnimeList"
              left={myAnimeListLogo}
              right={
                isTrackerAuthenticated('MyAnimeList') ? 'check' : undefined
              }
              onPress={async () => {
                if (isTrackerAuthenticated('MyAnimeList')) {
                  showModal('MyAnimeList');
                } else {
                  const auth = await getTracker('MyAnimeList').authenticate();
                  if (auth) {
                    setTracker('MyAnimeList', auth);
                  }
                }
              }}
              theme={theme}
            />
            <List.Item
              title="MangaUpdates"
              left={mangaUpdatesLogo}
              right={
                isTrackerAuthenticated('MangaUpdates') ? 'check' : undefined
              }
              onPress={() => {
                if (isTrackerAuthenticated('MangaUpdates')) {
                  showModal('MangaUpdates');
                } else {
                  showCredentialLogin('MangaUpdates');
                }
              }}
              theme={theme}
            />
            <List.Item
              title="Kitsu"
              left={kitsuLogo}
              right={isTrackerAuthenticated('Kitsu') ? 'check' : undefined}
              onPress={() => {
                if (isTrackerAuthenticated('Kitsu')) {
                  showModal('Kitsu');
                } else {
                  showCredentialLogin('Kitsu');
                }
              }}
              theme={theme}
            />
            <List.Item
              title="Azit Tracker"
              description="Your own Azit: novels only"
              left={azitLogo}
              right={isTrackerAuthenticated('Azit') ? 'check' : undefined}
              onPress={() => {
                if (isTrackerAuthenticated('Azit')) {
                  showModal('Azit');
                } else {
                  showCredentialLogin('Azit');
                }
              }}
              theme={theme}
            />
            {isTrackerAuthenticated('Azit') ? (
              <>
                <List.SubHeader theme={theme}>Azit Tracker</List.SubHeader>
                <List.Item
                  title="Link novels already in Azit by themselves"
                  description="Reading a novel your Azit has links it (nothing is created)"
                  right={
                    <Switch
                      value={azitAutoLink}
                      onValueChange={value => {
                        setAutoLink(value);
                        setAzitAutoLink(value);
                      }}
                    />
                  }
                  theme={theme}
                />
                <List.Item
                  title="Novels not linked to Azit"
                  description="Your library novels Azit does not track yet: open one to link it"
                  onPress={() => navigation.navigate('AzitUnlinked')}
                  theme={theme}
                />
                {azitQueued > 0 ? (
                  <List.Item
                    title={`${azitQueued} update(s) waiting for Azit`}
                    description="Kept while Azit could not be reached: tap to send them now"
                    onPress={async () => {
                      const auth = getAzitAuth();
                      const sent = auth ? await flushQueue(auth) : 0;
                      setAzitQueued(getQueue().length);
                      showToast(
                        sent
                          ? `Sent ${sent} update(s) to Azit`
                          : 'Azit still cannot be reached',
                      );
                    }}
                    theme={theme}
                  />
                ) : null}
              </>
            ) : null}
            <List.InfoItem
              title={getString('trackingScreen.info')}
              theme={theme}
            />
            {(isTrackerAuthenticated('MyAnimeList') &&
              getTrackerAuth('MyAnimeList')?.auth?.expiresAt &&
              getTrackerAuth('MyAnimeList')!.auth.expiresAt < new Date(now)) ||
            (isTrackerAuthenticated('Kitsu') &&
              getTrackerAuth('Kitsu')?.auth?.expiresAt &&
              getTrackerAuth('Kitsu')!.auth.expiresAt < new Date(now)) ? (
              <>
                <List.SubHeader theme={theme}>
                  {getString('common.settings')}
                </List.SubHeader>
                {isTrackerAuthenticated('MyAnimeList') &&
                  getTrackerAuth('MyAnimeList')?.auth?.expiresAt &&
                  getTrackerAuth('MyAnimeList')!.auth.expiresAt <
                    new Date(now) && (
                    <List.Item
                      title={
                        getString('trackingScreen.revalidate') + ' MyAnimeList'
                      }
                      onPress={async () => {
                        const trackerAuth = getTrackerAuth('MyAnimeList');
                        const revalidate =
                          getTracker('MyAnimeList')?.revalidate;
                        if (revalidate && trackerAuth) {
                          const auth = await revalidate(trackerAuth.auth);
                          setTracker('MyAnimeList', auth);
                        }
                      }}
                      theme={theme}
                    />
                  )}
                {isTrackerAuthenticated('Kitsu') &&
                  getTrackerAuth('Kitsu')?.auth?.expiresAt &&
                  getTrackerAuth('Kitsu')!.auth.expiresAt < new Date(now) && (
                    <List.Item
                      title={getString('trackingScreen.revalidate') + ' Kitsu'}
                      onPress={async () => {
                        const trackerAuth = getTrackerAuth('Kitsu');
                        const revalidate = getTracker('Kitsu')?.revalidate;
                        if (revalidate && trackerAuth) {
                          try {
                            const auth = await revalidate(trackerAuth.auth);
                            setTracker('Kitsu', auth);
                            showToast('Successfully refreshed Kitsu session');
                          } catch {
                            showToast(
                              'Failed to refresh Kitsu session. Please log in again.',
                            );
                            removeTracker('Kitsu');
                          }
                        }
                      }}
                      theme={theme}
                    />
                  )}
              </>
            ) : null}
          </List.Section>

          <ConfirmationDialog
            title={getString('common.logout')}
            message={getString('trackingScreen.logOutMessage', {
              name: logoutTrackerName,
            })}
            visible={visible}
            confirmLabel={getString('common.logout')}
            confirmTone="danger"
            onConfirm={() => {
              removeTracker(logoutTrackerName as any);
              hideModal();
            }}
            onDismiss={hideModal}
          />
          <TrackerLoginDialog
            visible={credentialLoginTracker !== null}
            trackerName={credentialLoginTracker || ''}
            onDismiss={hideCredentialLogin}
            onSubmit={handleCredentialLogin}
            usernameLabel={
              credentialLoginTracker === 'Kitsu'
                ? 'Email'
                : credentialLoginTracker === 'Azit'
                  ? 'Azit address (http://192.168.1.20:8080)'
                  : 'Username'
            }
            passwordLabel={
              credentialLoginTracker === 'Azit'
                ? 'Device token (azd_...)'
                : 'Password'
            }
          />
        </View>
      </Provider>
    </SafeAreaView>
  );
};

export default TrackerScreen;

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  screenPadding: {
    paddingVertical: 8,
  },
  trackerLogo: {
    width: 32,
    height: 32,
    resizeMode: 'contain',
    borderRadius: 4,
  },
});
