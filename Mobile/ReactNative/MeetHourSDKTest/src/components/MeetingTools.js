import React from 'react';
import {StyleSheet, Switch, Text, View} from 'react-native';
import styles, {colors} from '../styles/styles';

/**
 * Meeting tools, all on by default (as on the portal). Whiteboard and LivePad are sent in options[];
 * Presentation mode, Share audio and Share video as presentation_mode / share_audio / share_video (1/0).
 */
export const MEETING_TOOLS = [
  {key: 'whiteboard', label: 'Whiteboard', option: 'WHITE_BOARD'},
  {key: 'livepad', label: 'LivePad', option: 'LIVEPAD'},
  {key: 'presentation_mode', label: 'Presentation mode'},
  {key: 'share_audio', label: 'Share audio'},
  {key: 'share_video', label: 'Share video'},
];

export const DEFAULT_TOOLS = Object.fromEntries(MEETING_TOOLS.map(tool => [tool.key, true]));

/** The request fields for the chosen tools. `baseOptions` are other options[] values (e.g. ALLOW_GUEST). */
export function meetingToolParams(tools, baseOptions = []) {
  const params = {
    options: [
      ...baseOptions,
      ...MEETING_TOOLS.filter(t => t.option && tools[t.key]).map(t => t.option),
    ],
  };
  for (const tool of MEETING_TOOLS.filter(t => !t.option)) {
    params[tool.key] = tools[tool.key] ? 1 : 0;
  }
  return params;
}

export default function MeetingToolsField({tools, onChange}) {
  return (
    <View>
      <Text style={styles.label}>Meeting tools</Text>
      {MEETING_TOOLS.map(tool => (
        <View key={tool.key} style={local.row}>
          <Text style={local.text}>{tool.label}</Text>
          <Switch
            accessibilityLabel={tool.label}
            value={tools[tool.key]}
            onValueChange={on => onChange({...tools, [tool.key]: on})}
            trackColor={{true: colors.primary}}
          />
        </View>
      ))}
      <Text style={local.hint}>
        Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video.
      </Text>
    </View>
  );
}

const local = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4},
  text: {fontSize: 15, color: colors.text},
  hint: {fontSize: 12, color: colors.muted, marginTop: 4},
});
