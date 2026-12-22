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

    component Label: Text {
        color: "#e8ebf0"
        font.pixelSize: 14
        font.weight: Font.Medium
    }
    component Key: Row {
        property alias dot: dot.color
        property alias text: label.text
        spacing: 8
        Rectangle { id: dot; width: 10; height: 10; radius: 5; anchors.verticalCenter: parent.verticalCenter }
        Label { id: label; color: "#9aa3b2" }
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
            x: root.state.box?.x ?? 0
            y: root.state.box?.y ?? 0
            width: root.state.box?.w ?? 0
            height: root.state.box?.h ?? 0
            source: root.state.image ? "file://" + root.state.image : ""
            cache: false
            smooth: true
        }
        // Shown the whole time the overlay is on, so it is clear that it is.
        Rectangle {
            visible: root.state.message !== undefined || root.state.score !== undefined
            anchors { horizontalCenter: parent.horizontalCenter; bottom: parent.bottom; bottomMargin: 20 }
            width: bar.width + 36
            height: 42
            radius: 14
            color: "#181b21"
            border.color: "#2b303a"
            Row {
                id: bar
                anchors.centerIn: parent
                spacing: 18
                Label { visible: root.state.message !== undefined; text: root.state.message ?? "" }
                Label { visible: root.state.score !== undefined; text: "Score " + root.state.score }
                Key { visible: root.state.score !== undefined; dot: "#ff2c36"; text: "Longest look" }
                Key { visible: root.state.score !== undefined; dot: "#2f66ff"; text: "Quick glance" }
            }
        }
    }
}
