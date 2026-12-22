import 'package:flutter/material.dart';
import 'package:flutter_datetime_picker_plus/flutter_datetime_picker_plus.dart' as picker;
import 'package:meet_hour/meet_hour.dart';
import 'package:meet_hour/types/contacts_type.dart';
import 'package:meet_hour/types/schedule_meeting_type.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:syncfusion_flutter_datepicker/datepicker.dart';
import 'package:intl/intl.dart';
import 'package:flutter_native_timezone/flutter_native_timezone.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';

// Create a Form widget.
class MyCustomForm extends StatefulWidget {
  const MyCustomForm({
    super.key,
    required this.onNavigateJoin,
    required this.onNavigateHome,
  });

  final ValueChanged<String> onNavigateJoin;
  final VoidCallback onNavigateHome;

  @override
  MyCustomFormState createState() {
    return MyCustomFormState();
  }
}

// Create a corresponding State class.
// This class holds data related to the form.
class MyCustomFormState extends State<MyCustomForm> {
  String meetingName = "";
  String passcode = "";
  String meetingDate = "";
  String meetingTime = "";
  String meetingMeridiem = "";
  String meetingTimezone = "";
  List<String> selectedModerators = [];
  List<String> selectedParticipants = [];
  var attend = [];
  var hostusers = [];
  List<String> timezones = [];
  List<String> contacts = [];
  bool isLoadingContacts = false;
  bool isLoadingTimezones = false;
  bool contactsLoaded = false;
  String? contactsError;
  String? timezonesError;
  var contactIds = [];
  final _formKey = GlobalKey<FormState>();
  bool isLoader = false;
  bool isInstant = false;
  bool hasToken = false;

  @override
  void initState() {
    super.initState();
    _loadTokenAndContacts();
  }

  Future<void> _loadTokenAndContacts() async {
    final prefs = await SharedPreferences.getInstance();
    final accessToken = prefs.getString('access_token');
    if (!mounted) return;
    setState(() => hasToken = (accessToken ?? '').isNotEmpty);
    if (hasToken) await _loadContactsAndTimezones();
  }

  Future<void> refreshTokenStatus() async {
    final prefs = await SharedPreferences.getInstance();
    final token = prefs.getString('access_token');
    final updatedStatus = (token ?? '').isNotEmpty;
    if (!mounted || updatedStatus == hasToken) return;
    setState(() => hasToken = updatedStatus);
    if (hasToken) await _loadContactsAndTimezones();
  }

  Future<void> _loadContactsAndTimezones() async {
    await Future.wait([getContacts(), getTimezone()]);
  }

  // Create a global key that uniquely identifies the Form widget
  // and allows validation of the form.
  //
  // Note: This is a GlobalKey<FormState>,
  // not a GlobalKey<MyCustomFormState>.

  Widget loader() {
    return Container(
      child: CircularProgressIndicator(
        semanticsLabel: 'Circular progress indicator',
      ),
    );
  }

  Widget emptyWidget() {
    return SizedBox.shrink();
  }

  void onDateSelectionChanged(DateRangePickerSelectionChangedArgs args) {
    print(args.value);
  }

  Future<void> getTimezone() async {
    if (isLoadingTimezones) return;
    setState(() {
      isLoadingTimezones = true;
      timezonesError = null;
    });
    try {
      final prefs = await SharedPreferences.getInstance();
      final accessToken = prefs.getString('access_token');
      if (accessToken == null || accessToken.isEmpty) {
        throw StateError('Get an access token on the Home page first.');
      }

      final response = await ApiServices.timezone(accessToken);
      if (response is! Map || response['timezones'] is! List) {
        throw StateError(response is Map
            ? response['message']?.toString() ?? 'No time zones were returned.'
            : 'The time zone request returned an invalid response.');
      }
      final fetched = (response['timezones'] as List)
          .whereType<Map>()
          .map((zone) => zone['value']?.toString() ?? '')
          .where((zone) => zone.isNotEmpty)
          .toSet()
          .toList()
        ..sort((a, b) => a.toLowerCase().compareTo(b.toLowerCase()));
      if (mounted) {
        setState(() {
          timezones = fetched;
          if (fetched.isEmpty) timezonesError = 'No time zones were returned.';
        });
      }
    } catch (error) {
      debugPrint('Load time zones: $error');
      if (mounted) setState(() => timezonesError = error.toString());
    } finally {
      if (mounted) setState(() => isLoadingTimezones = false);
    }
  }

  void addParticipant(List participants) {
    var attendees = [];
    participants.forEach((element) {
      attendees.add(element.toString().split(',')[0].split('-')[1]);
    });
    setState(() {
      attend = attendees;
    });
  }

  void addModerator(List moderators) {
    var hosts = [];
    moderators.forEach((element) {hosts.add(element.toString().split(',')[0].split('-')[1]);});
    setState(() {
      hostusers = hosts;
    });
  }

  Future<void> getContacts() async {
    if (isLoadingContacts) return;
    setState(() {
      isLoadingContacts = true;
      contactsError = null;
    });
    try {
      final prefs = await SharedPreferences.getInstance();
      final accessToken = prefs.getString('access_token');
      if (accessToken == null || accessToken.isEmpty) {
        throw StateError('Get an access token on the Home page first.');
      }
      const pageSize = 10;
      final fetchedContacts = <Map>[];
      final seenIds = <String>{};
      for (var page = 1; page <= 100; page++) {
        final response = await ApiServices.contactsList(
          accessToken,
          ContactsType(exclude_hosts: 0, limit: pageSize, page: page),
        );
        if (response is! Map || response['contacts'] is! List) {
          throw StateError(response is Map
              ? response['message']?.toString() ?? 'No contacts were returned.'
              : 'The contacts request returned an invalid response.');
        }
        final pageContacts = (response['contacts'] as List)
            .whereType<Map>()
            .where((contact) => contact['id'] != null)
            .toList();
        final newContacts = pageContacts
            .where((contact) => seenIds.add(contact['id'].toString()))
            .toList();
        fetchedContacts.addAll(newContacts);
        if (pageContacts.length < pageSize || newContacts.isEmpty) break;
      }
      final fetched = fetchedContacts
          .map((contact) =>
              'ID-${contact['id']}, Email-${contact['email'] ?? ''}')
          .toList();
      if (mounted) {
        setState(() {
          contacts = fetched;
          contactsLoaded = true;
          if (fetched.isEmpty) {
            contactsError = 'No contacts found in this Meet Hour account.';
          }
        });
      }
    } catch (error) {
      debugPrint('Load contacts: $error');
      if (mounted) setState(() => contactsError = error.toString());
    } finally {
      if (mounted) setState(() => isLoadingContacts = false);
    }
  }

  Future<void> _openContactPicker({
    required String title,
    required List<String> selectedItems,
    required void Function(List<String>) onConfirm,
  }) async {
    if (!contactsLoaded && !isLoadingContacts) {
      await getContacts();
    }
    if (!mounted) return;
    if (contacts.isEmpty) {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Contacts unavailable'),
          content: Text(contactsError ?? 'No contacts are available to select.'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Close'),
            ),
            TextButton(
              onPressed: () {
                Navigator.pop(dialogContext);
                getContacts();
              },
              child: const Text('Retry'),
            ),
          ],
        ),
      );
      return;
    }
    await _showMultiSelectDialog(
      context: context,
      items: contacts,
      selectedItems: selectedItems,
      title: title,
      onConfirm: onConfirm,
    );
  }

  Future<dynamic> instantMeeting() async {
    setState(() {
      isInstant = true;
    });
    String timezoneResponse = '';
    try {
      timezoneResponse = await FlutterNativeTimezone.getLocalTimezone();
      var now = DateTime.now();

  String formattedDate = DateFormat('dd-MM-yyyy').format(now);

  String timeString = DateFormat('hh:mm a').format(now);
  List<String> parts = timeString.split(' ');

  String time = '';
  String meridiem = '';
  if (parts.length >= 2) {
    time = parts[0]; // '09:45'
    meridiem = parts[1]; // 'AM'
  } else {
    // Fallback if format is unexpected
    time = parts[0];
    meridiem = 'AM'; // or handle error
  }
      final prefs = await SharedPreferences.getInstance();
      final String? access_token = prefs.getString('access_token');

      Map<String, dynamic> response = await ApiServices.scheduleMeeting(
          access_token.toString(),
          ScheduleMeetingType(
              meetingDate: formattedDate,
              meetingMeridiem: meridiem,
              meetingName: "Quick Meeting",
              meetingTime: time,
              passcode: "123456",
              send_calendar_invite: 1,
              is_show_portal: 1,
              timezone: timezoneResponse));
      if (response['success'] == true) {
        await prefs.setString('meeting_id', response['data']['meeting_id']);
        return response;
      }
    } catch (e) {
      print(e);
    } finally {
      setState(() {
        isInstant = false;
      });
    }
  }

  Future<void> _showMultiSelectDialog({
  required BuildContext context,
  required List<String> items,
  required List<String> selectedItems,
  required String title,
  required void Function(List<String>) onConfirm,
}) async {
  final tempSelected = List<String>.from(selectedItems);

  await showDialog(
    context: context,
    builder: (context) {
      return AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(
          child: Column(
            children: items.map((item) {
              final isSelected = tempSelected.contains(item);
              return CheckboxListTile(
                title: Text(item),
                value: isSelected,
                onChanged: (bool? value) {
                  if (value == true) {
                    tempSelected.add(item);
                  } else {
                    tempSelected.remove(item);
                  }
                  (context as Element).markNeedsBuild(); // Refresh dialog state
                },
              );
            }).toList(),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text("Cancel"),
          ),
          ElevatedButton(
            onPressed: () {
              Navigator.of(context).pop();
              onConfirm(tempSelected);
            },
            child: const Text("Confirm"),
          ),
        ],
      );
    },
  );
}


  Future<dynamic> scheduleMeeting() async {
    setState(() {
      isLoader = true;
    });
    try {
      final prefs = await SharedPreferences.getInstance();
      final String? access_token = prefs.getString('access_token');

      Map<String, dynamic> response = await ApiServices.scheduleMeeting(
          access_token.toString(),
          ScheduleMeetingType(
              meetingDate: meetingDate,
              meetingMeridiem: meetingMeridiem,
              meetingName: meetingName,
              meetingTime: meetingTime,
              send_calendar_invite: 1,
              is_show_portal: 1,
              passcode: passcode,
              timezone: meetingTimezone,
              attend: attend,
              hostusers: hostusers));
      if (response['success'] == true) {
        await prefs.setString('meeting_id', response['data']['meeting_id']);
        return response;
      }
    } catch (error) {
      print(error);
    } finally {
      setState(() {
        isLoader = false;
      });
    }
  }

  Future<void> _showMeetingCreated(Map<String, dynamic> response) async {
    final data = response['data'] as Map<String, dynamic>? ?? {};
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetContext) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Icon(Icons.check_circle, color: AppColors.success, size: 44),
            const SizedBox(height: 10),
            const Center(
              child: Text(
                'Meeting created',
                style: TextStyle(
                  color: AppColors.text,
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: 12),
            _MeetingDetail(label: 'Meeting name', value: data['topic']),
            _MeetingDetail(label: 'Meeting ID', value: data['meeting_id']),
            _MeetingDetail(label: 'Passcode', value: data['pcode']),
            _MeetingDetail(label: 'Join link', value: data['joinURL']),
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: () {
                Navigator.of(sheetContext).pop();
                final meetingId = data['meeting_id']?.toString();
                if (meetingId != null && meetingId.isNotEmpty) {
                  widget.onNavigateJoin(meetingId);
                } else {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('The created meeting did not include a meeting ID.'),
                    ),
                  );
                }
              },
              child: const Text('Choose how to join'),
            ),
            TextButton(
              onPressed: () => Navigator.of(sheetContext).pop(),
              child: const Text('Close'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const AppPageHeading(
            title: 'Schedule',
            subtitle: 'Create a meeting now, or schedule one for later.',
          ),
          if (!hasToken)
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const AppCardTitle('Access token needed'),
                  const SizedBox(height: 4),
                  const Text(
                    'Get an access token on the Home page first.',
                    style: TextStyle(color: AppColors.muted),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton(
                    onPressed: widget.onNavigateHome,
                    child: const Text('Go to Home'),
                  ),
                ],
              ),
            ),
          AppCard(
            child: Form(
              key: _formKey,
              child: Column(
                children: [
                  const Align(
                    alignment: Alignment.centerLeft,
                    child: AppCardTitle('Schedule a meeting'),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Pick a time and invite people from your Meet Hour contacts. Moderators can start and manage the meeting.',
                    style: TextStyle(color: AppColors.muted, height: 1.4),
                  ),
                  const SizedBox(height: 12),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.symmetric(
                            vertical: 5.0, horizontal: 8.0),
                        child: TextFormField(
                          onChanged: (text) {
                            setState(() {
                              meetingName = text;
                            });
                          },
                          decoration: InputDecoration(
                              border: OutlineInputBorder(),
                              hintText: 'Meeting Name'),
                          // The validator receives the text that the user has entered.
                          validator: (value) {
                            if (value == null || value.isEmpty) {
                              return 'Please enter some text';
                            }
                            return null;
                          },
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.symmetric(
                            vertical: 5.0, horizontal: 8.0),
                        child: TextFormField(
                          onChanged: (text) {
                            setState(() {
                              passcode = text;
                            });
                          },
                          decoration: InputDecoration(
                              border: OutlineInputBorder(),
                              hintText: 'Meeting Passcode'),
                          // The validator receives the text that the user has entered.
                          validator: (value) {
                            if (value == null || value.isEmpty) {
                              return 'Cannot leave this field empty';
                            }
                            return null;
                          },
                        ),
                      ),

                      //   SfDateRangePicker(
                      //   onSelectionChanged: onDateSelectionChanged,
                      //   selectionMode: DateRangePickerSelectionMode.single,
                      // ),
                      TextButton(
                          onPressed: () {
                            picker.DatePicker.showDatePicker(context,
                                showTitleActions: true,
                                minTime: DateTime(DateTime.now().year,
                                    DateTime.now().month, DateTime.now().day),
                                onChanged: (date) {}, onConfirm: (date) {
                              setState(() {
                                meetingDate = DateFormat('dd-MM-yyyy')
                                    .format(date)
                                    .toString();
                              });
                            },
                                currentTime: DateTime.now(),
                                locale: picker.LocaleType.en);
                          },
                          child: Text(
                            'Select Meeting Date',
                            style: TextStyle(color: Colors.blue),
                          )),
                     TextButton(
      onPressed: () {
        picker.DatePicker.showTimePicker(
          context,
          showTitleActions: true,
          onChanged: (time) {
            print('change $time'); // Debug: Log time changes
          },
          onConfirm: (time) {
            try {
              // Format time in 12-hour format with leading zero for hours
              int hour = time.hour % 12;
              if (hour == 0) hour = 12; // Handle midnight/noon
              String formattedTime = '${hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')} ${time.hour >= 12 ? 'PM' : 'AM'}';

              // Split the formatted time
              List<String> timeParts = formattedTime.split(' ');
              String meetingTimeTemp = '';
              String meetingMeridiemTemp = '';

              // Check if split produced at least two parts
              if (timeParts.length >= 2) {
                meetingTimeTemp = timeParts[0]; // e.g., "06:50"
                meetingMeridiemTemp = timeParts[1]; // e.g., "PM"
              } else {
                meetingTimeTemp = DateFormat.Hm('en_US').format(time); // e.g., "18:50"
                meetingMeridiemTemp = time.hour >= 12 ? 'PM' : 'AM';
                // Convert to 12-hour format with leading zero
                hour = time.hour % 12;
                if (hour == 0) hour = 12;
                meetingTimeTemp = '${hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
              }

              setState(() {
                meetingTime = meetingTimeTemp;
                meetingMeridiem = meetingMeridiemTemp;
              });
            } catch (e) {
              print('Error formatting time: $e');
              // Fallback values
              setState(() {
                int hour = time.hour % 12;
                if (hour == 0) hour = 12;
                meetingTime = '${hour.toString().padLeft(2, '0')}:${time.minute.toString().padLeft(2, '0')}';
                meetingMeridiem = time.hour >= 12 ? 'PM' : 'AM';
              });
            }
          },
          currentTime: DateTime.now(), // Default to 07:10 PM IST
          locale: picker.LocaleType.en, // Ensure 12-hour format
        );
      },
      child: Text(
        'Select Meeting Time',
        style: TextStyle(color: Colors.blue),
      ),
    ), Padding(
  padding: const EdgeInsets.symmetric(vertical: 5.0, horizontal: 8.0),
  child: DropdownButtonFormField<String>(
    decoration: const InputDecoration(
      labelText: "Select Timezone",
      hintText: "Select your timezone",
      border: OutlineInputBorder(),
    ),
    initialValue: meetingTimezone.isNotEmpty ? meetingTimezone : null,
    items: timezones.map((String timezone) {
      return DropdownMenuItem<String>(
        value: timezone,
        child: Text(timezone),
      );
    }).toList(),
    onChanged: (String? newValue) {
      if (newValue != null) {
        setState(() {
          meetingTimezone = newValue;
        });
      }
    },
  ),
),

                      if (isLoadingTimezones)
                        const Padding(
                          padding: EdgeInsets.symmetric(horizontal: 8),
                          child: LinearProgressIndicator(),
                        ),
                      if (timezonesError != null)
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          child: Text(
                            'Could not load time zones: $timezonesError',
                            style: const TextStyle(color: AppColors.warning),
                          ),
                        ),
                      if (timezonesError != null)
                        Align(
                          alignment: Alignment.centerLeft,
                          child: TextButton(
                            onPressed: isLoadingTimezones ? null : getTimezone,
                            child: const Text('Retry time zones'),
                          ),
                        ),

                      Padding(
  padding: const EdgeInsets.symmetric(vertical: 5.0, horizontal: 8.0),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text("Select Participant/s"),
      const SizedBox(height: 5),
      ElevatedButton(
        onPressed: isLoadingContacts
            ? null
            : () {
          _openContactPicker(
            selectedItems: selectedParticipants,
            title: "Select Participant/s",
            onConfirm: (selected) {
              setState(() {
                selectedParticipants = selected;
              });
              addParticipant(selected);
            },
          );
        },
        child: Text(isLoadingContacts ? "Loading contacts..." : "Choose Participants"),
      ),
      if (contactsError != null)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text(
            contactsError!,
            style: const TextStyle(color: AppColors.warning),
          ),
        ),
      if (contactsError != null)
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            onPressed: isLoadingContacts ? null : getContacts,
            child: const Text('Retry contacts'),
          ),
        ),
      Wrap(
        spacing: 6.0,
        children: selectedParticipants.map((e) => Chip(label: Text(e))).toList(),
      ),
    ],
  ),
),

                      Padding(
  padding: const EdgeInsets.symmetric(vertical: 5.0, horizontal: 8.0),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      const Text("Select Moderator/s"),
      const SizedBox(height: 5),
      ElevatedButton(
        onPressed: isLoadingContacts
            ? null
            : () {
          _openContactPicker(
            selectedItems: selectedModerators,
            title: "Select Moderator/s",
            onConfirm: (selected) {
              setState(() {
                selectedModerators = selected;
              });
              addModerator(selected);
            },
          );
        },
        child: const Text("Choose Moderators"),
      ),
      Wrap(
        spacing: 6.0,
        children: selectedModerators.map((e) => Chip(label: Text(e))).toList(),
      ),
    ],
  ),
),

                      Container(
                        child: isLoader ? loader() : emptyWidget(),
                      ),
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 16.0),
                        child: ElevatedButton(
                          onPressed: !hasToken || isLoader
                              ? null
                              : () async {
                            // Validate returns true if the form is valid, or false otherwise.
                            var response = await scheduleMeeting();
                            if (response != null && response['success'] == true) {
                              await _showMeetingCreated(response);
                            }
                          },
                          child: const Text('Schedule a meeting',
                              style: TextStyle(fontSize: 20)),
                        ),
                      ),
                      Container(
                        child: isInstant ? loader() : emptyWidget(),
                      ),
                      ElevatedButton(
                        onPressed: !hasToken || isInstant
                            ? null
                            : () async {
                          // Validate returns true if the form is valid, or false otherwise.
                          var response = await instantMeeting();
                          if (response != null && response['success'] == true) {
                            await _showMeetingCreated(response);
                          }
                        },
                        child: const Text(
                          'Instant Meeting',
                          style: TextStyle(fontSize: 20),
                        ),
                      )
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MeetingDetail extends StatelessWidget {
  const _MeetingDetail({required this.label, required this.value});

  final String label;
  final dynamic value;

  @override
  Widget build(BuildContext context) {
    if (value == null || value.toString().isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              color: AppColors.muted,
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 3),
          SelectableText(
            value.toString(),
            style: const TextStyle(color: AppColors.text, fontSize: 16),
          ),
          const Divider(height: 16),
        ],
      ),
    );
  }
}
