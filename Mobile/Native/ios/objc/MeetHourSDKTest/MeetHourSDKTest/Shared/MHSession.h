//
//  MHSession.h
//  Created by MeetHour, LLC.
//  Copyright © Meet Hour, LLC. All rights reserved.
//
//  App-wide state: the token backend URL, the Meet Hour REST client and the last SDK calls (for the "API calls on
//  this page" panel). The access token comes from POST {backend}/token and is kept in memory only; the client
//  secret and the account password stay on the backend.

#import <Foundation/Foundation.h>
@import MeetHourAPI;

NS_ASSUME_NONNULL_BEGIN

/// Posted when the connection changes (connected, disconnected, connecting, error).
extern NSNotificationName const MHSessionDidChangeNotification;
/// Posted when another screen asks the Join tab to join; userInfo holds an MHJoinRequest under "request".
extern NSNotificationName const MHJoinRequestedNotification;
/// Posted when a screen wants the Settings page.
extern NSNotificationName const MHShowSettingsNotification;

/// One SDK call, kept for the API panel.
@interface MHApiCall : NSObject
@property (nonatomic, copy) NSString *method;
@property (nonatomic, copy) NSDictionary *request;
@property (nonatomic, strong, nullable) id response;
@property (nonatomic, copy, nullable) NSString *error;
@end

/// A join another screen asked for: a meeting and, for a role link, its token.
@interface MHJoinRequest : NSObject
@property (nonatomic, copy) NSString *meetingId;
@property (nonatomic, copy, nullable) NSString *jwt;
@property (nonatomic, copy, nullable) NSString *pcode;
@property (nonatomic, copy, nullable) NSString *label;
+ (instancetype)requestWithMeetingId:(NSString *)meetingId jwt:(nullable NSString *)jwt pcode:(nullable NSString *)pcode label:(nullable NSString *)label;
@end

@interface MHSession : NSObject
@property (class, nonatomic, readonly) MHSession *shared;

@property (nonatomic, copy) NSString *backendURL;
/// The Meet Hour API server: saved in Settings (`api_url`), else MeetHourApiURL in Info.plist.
@property (nonatomic, copy, readonly) NSString *apiURL;
@property (nonatomic, strong, readonly, nullable) MeetHourClient *client;
@property (nonatomic, readonly) BOOL isConnected;
@property (nonatomic, readonly) BOOL connecting;
@property (nonatomic, copy, readonly, nullable) NSString *userEmail;
@property (nonatomic, copy, readonly, nullable) NSString *connectError;
/// Newest first, at most 30.
@property (nonatomic, readonly) NSArray<MHApiCall *> *calls;

/// Saves the token backend URL.
- (void)saveBackendURL:(NSString *)url;
/// Saves the API server URL (empty: the Info.plist default).
- (void)saveApiURL:(NSString *)url;
/// Gets an access token from the backend and checks it with account.getUserDetails.
- (void)connectWithCompletion:(nullable void (^)(BOOL ok))completion;
- (void)disconnect;
- (void)record:(MHApiCall *)call;
/// The last recorded call of one of the methods, if any.
- (nullable MHApiCall *)lastCallOf:(NSArray<NSString *> *)methods;
/// Asks the Join tab to join (and shows it).
- (void)requestJoin:(MHJoinRequest *)request;
/// GET {backend}/<path> as JSON (the webhook events). Calls back on the main queue.
- (void)backendGet:(NSString *)path completion:(void (^)(NSDictionary *_Nullable json, NSString *_Nullable error))completion;
@end

NS_ASSUME_NONNULL_END
