"""Connection hints from Qt. Every failure here means "assume online"."""
from aqt.utils import qconnect


class Network:
    def __init__(self, on_online):
        self.on_online = on_online
        self.info = None
        try:
            from PyQt6.QtNetwork import QNetworkInformation as Info
            if Info.loadBackendByFeatures(Info.Feature.Reachability):
                self.info = Info.instance()
                self.state = Info.Reachability
                qconnect(self.info.reachabilityChanged, self.changed)
        except Exception:
            self.info = None

    def changed(self, state):
        if state == self.state.Online:
            self.on_online()

    def offline(self):
        try:
            return self.info is not None and self.info.reachability() == self.state.Disconnected
        except Exception:
            return False
