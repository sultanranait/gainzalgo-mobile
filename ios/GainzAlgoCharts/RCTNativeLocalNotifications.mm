#import "RCTNativeLocalNotifications.h"

#import <UserNotifications/UserNotifications.h>

@interface RCTNativeLocalNotifications () <UNUserNotificationCenterDelegate>
@end

@implementation RCTNativeLocalNotifications

+ (NSString *)moduleName
{
  return @"NativeLocalNotifications";
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeLocalNotificationsSpecJSI>(params);
}

- (instancetype)init
{
  if (self = [super init]) {
    // Alerts fire while the app is open, so they must show in the foreground too.
    UNUserNotificationCenter.currentNotificationCenter.delegate = self;
  }
  return self;
}

- (void)getStatus:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [UNUserNotificationCenter.currentNotificationCenter
      getNotificationSettingsWithCompletionHandler:^(UNNotificationSettings *settings) {
        switch (settings.authorizationStatus) {
          case UNAuthorizationStatusNotDetermined:
            resolve(@"undetermined");
            break;
          case UNAuthorizationStatusDenied:
            resolve(@"denied");
            break;
          default:
            resolve(@"granted");
        }
      }];
}

- (void)requestPermission:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [UNUserNotificationCenter.currentNotificationCenter
      requestAuthorizationWithOptions:UNAuthorizationOptionAlert | UNAuthorizationOptionSound
                    completionHandler:^(BOOL granted, NSError *_Nullable error) {
                      resolve(@(granted));
                    }];
}

- (void)show:(NSString *)title body:(NSString *)body
{
  UNMutableNotificationContent *content = [UNMutableNotificationContent new];
  content.title = title;
  content.body = body;
  content.sound = UNNotificationSound.defaultSound;
  UNNotificationRequest *request = [UNNotificationRequest requestWithIdentifier:NSUUID.UUID.UUIDString
                                                                        content:content
                                                                        trigger:nil];
  [UNUserNotificationCenter.currentNotificationCenter addNotificationRequest:request withCompletionHandler:nil];
}

- (void)userNotificationCenter:(UNUserNotificationCenter *)center
       willPresentNotification:(UNNotification *)notification
         withCompletionHandler:(void (^)(UNNotificationPresentationOptions))completionHandler
{
  completionHandler(UNNotificationPresentationOptionBanner | UNNotificationPresentationOptionList |
                    UNNotificationPresentationOptionSound);
}

@end
