//
//  MHPageViewController.h
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  Base of every page: a scrolling column on the content background with the white header card (icon, title,
//  subtitle), an alert area, the page's content and the "API calls on this page" panel at the bottom.

#import <UIKit/UIKit.h>
#import "MHTheme.h"
#import "MHJSON.h"
#import "MHSession.h"

NS_ASSUME_NONNULL_BEGIN

typedef void (^MHResultBlock)(NSDictionary *_Nullable result, NSError *_Nullable error);
/// Runs one SDK method and passes its completion handler on.
typedef void (^MHSDKCall)(MeetHourClient *client, MHResultBlock done);

#define MHWeakSelf __weak typeof(self) weakSelf = self

@interface MHPageViewController : UIViewController

- (instancetype)initWithTitle:(NSString *)title subtitle:(NSString *)subtitle icon:(NSString *)icon methods:(NSArray<NSString *> *)methods;

@property (nonatomic, copy, readonly) NSString *pageTitle;
/// The SDK methods listed in the API panel.
@property (nonatomic, copy) NSArray<NSString *> *sdkMethods;
/// Pages that need a connection show "Connect your account" instead of their content when there is none (YES).
@property (nonatomic) BOOL needsConnection;
/// Holds the page's own views, between the alerts and the API panel.
@property (nonatomic, strong, readonly) UIStackView *contentStack;

/// Loads the page. Called when it first appears, on pull to refresh and when the connection changes. Override.
- (void)refresh;
/// Removes the page's own views.
- (void)clearContent;
- (void)addContent:(UIView *)view;

/// Runs an SDK call, records it for the API panel and calls `then` with the result; errors go to the alert area.
- (void)run:(NSString *)method params:(NSDictionary *)params call:(MHSDKCall)call then:(void (^)(NSDictionary *result))then;
/// As above, with your own error handling.
- (void)run:(NSString *)method params:(NSDictionary *)params call:(MHSDKCall)call
       then:(void (^)(NSDictionary *result))then failed:(void (^)(NSError *error))failed;

/// The API's message in a danger alert, or a warning with an upgrade link when the plan lacks the feature.
- (void)showError:(NSError *)error;
- (void)showMessage:(NSString *)text tone:(MHTone)tone;
- (void)clearAlerts;
/// True for the API's "your plan doesn't include this" answers (code 1181, or a message about the plan).
- (BOOL)isPlanError:(NSError *)error;
/// A short notice that goes away by itself.
- (void)toast:(NSString *)text;
/// Asks before doing something; `action` is the confirm button's title.
- (void)confirm:(NSString *)title message:(NSString *)message action:(NSString *)action destructive:(BOOL)destructive then:(MHAction)then;
/// Copies the text and says so.
- (void)copyText:(NSString *)text;
- (void)showSettings;
@end

/// A modal form: a scrolling column of views with Cancel and a save button in a brand navigation bar.
@interface MHSheetViewController : UIViewController
- (instancetype)initWithTitle:(NSString *)title saveTitle:(nullable NSString *)saveTitle views:(NSArray<UIView *> *)views onSave:(nullable void (^)(MHSheetViewController *sheet))onSave;
@property (nonatomic, strong, readonly) UIStackView *stack;
- (void)presentFrom:(UIViewController *)presenter;
- (void)close;
@end

/// A searchable list to pick one or several items.
@interface MHChoiceViewController : UITableViewController
- (instancetype)initWithTitle:(NSString *)title items:(NSArray<NSString *> *)items selected:(NSIndexSet *)selected
                     multiple:(BOOL)multiple completion:(void (^)(NSIndexSet *selected))completion;
- (void)presentFrom:(UIViewController *)presenter;
@end

/// Styles a navigation controller's bar in the brand colour.
void MHStyleNavigationBar(UINavigationController *navigation);

NS_ASSUME_NONNULL_END
