// Draws the heatmap above every window and lets all clicks through.
import QtQuick
import Quickshell
import Quickshell.Io
import Quickshell.Wayland

ShellRoot {
    id: root
    property var state: ({})

    FileView {
        path: Quickshell.env("RESUME_HEATMAP_STATE")
        watchChanges: true
        onFileChanged: reload()
        onLoaded: {
            try { root.state = JSON.parse(text()) } catch (e) {} // caught mid-write; the next change follows
        }
    }

    component Pill: Rectangle {
        property alias text: label.text
        visible: text !== ""
        width: label.width + 24
        height: label.height + 12
        radius: 9
        color: "#181b21"
        border.color: "#2b303a"
        Text {
            id: label
            anchors.centerIn: parent
            color: "#e8ebf0"
            font.pixelSize: 14
            font.weight: Font.Medium
        }
    }

    PanelWindow {
        screen: Quickshell.screens.find(s => s.name === root.state.screen) ?? Quickshell.screens[0]
        anchors { top: true; bottom: true; left: true; right: true }
        color: "transparent"
        exclusionMode: ExclusionMode.Ignore
        mask: Region {}
        WlrLayershell.layer: WlrLayer.Overlay
        WlrLayershell.keyboardFocus: WlrKeyboardFocus.None
        WlrLayershell.namespace: "resume-heatmap"

        Image {
            id: heat
            x: root.state.box?.x ?? 0
            y: root.state.box?.y ?? 0
            width: root.state.box?.w ?? 0
            height: root.state.box?.h ?? 0
            source: root.state.image ? "file://" + root.state.image : ""
            cache: false
            smooth: true
        }
        Pill {
            text: root.state.score !== undefined ? "Score " + root.state.score : ""
            anchors { right: heat.right; top: heat.top; margins: 12 }
        }
        Pill {
            text: root.state.message ?? ""
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom; bottomMargin: 60 }
        }
    }
}
