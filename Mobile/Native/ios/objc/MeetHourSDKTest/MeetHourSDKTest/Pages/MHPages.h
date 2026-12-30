//
//  MHPages.h
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Every page of the example, one class each (titles and SDK calls as in Web/_shared/PAGES.md).

#import "MHPageViewController.h"

NS_ASSUME_NONNULL_BEGIN

/// Welcome: connection, next meeting, quick actions, stats.
@interface MHHomeViewController : MHPageViewController
- (instancetype)init;
@end

/// Upcoming, past, missed and archived meetings.
@interface MHMeetingsViewController : MHPageViewController
- (instancetype)init;
@end

/// One meeting: details, attendees, occurrences.
@interface MHMeetingDetailsViewController : MHPageViewController
- (instancetype)initWithMeetingId:(NSString *)meetingId;
@end

/// Schedule a meeting, or edit one.
@interface MHScheduleViewController : MHPageViewController
- (instancetype)init;
/// Edit mode: the form is filled from viewMeeting and saved with editMeeting.
- (instancetype)initWithMeetingId:(nullable NSString *)meetingId;
@end

@interface MHContactsViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHHostsViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHRecordingsViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHTranscriptionsViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHAnalyticsViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHWebinarsViewController : MHPageViewController
- (instancetype)init;
@end

/// A webinar's Overview / Registration / Registrants / Payments / People tabs.
@interface MHWebinarDetailsViewController : MHPageViewController
- (instancetype)initWithRoom:(NSString *)room title:(NSString *)title;
@end

@interface MHSubscriptionViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHNotificationsViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHWebhooksViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHExplorerViewController : MHPageViewController
- (instancetype)init;
@end

@interface MHSettingsViewController : MHPageViewController
- (instancetype)init;
@end

/// The More tab: a grouped list of the other pages.
@interface MHMoreViewController : UITableViewController
- (instancetype)init;
@end

NS_ASSUME_NONNULL_END
