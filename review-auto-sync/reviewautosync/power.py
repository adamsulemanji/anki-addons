"""macOS sleep and wake notices through IOKit. Does nothing elsewhere.

The system waits up to 30 seconds for each app to allow sleep, which covers
closing the lid, choosing Sleep and idle sleep. Constants and signatures come
from Apple's IOMessage.h and IOPMLib.h. Notices arrive on the main thread.
"""
import ctypes
import sys
from ctypes import CFUNCTYPE, POINTER, byref, c_int, c_ssize_t, c_uint32, c_void_p

CAN_SLEEP, WILL_SLEEP, HAS_POWERED_ON = 0xE0000270, 0xE0000280, 0xE0000300
_CALLBACK = CFUNCTYPE(None, c_void_p, c_uint32, c_uint32, c_void_p)
_FRAMEWORK = "/System/Library/Frameworks/{0}.framework/{0}"
_keep = []  # The system holds pointers to these until Anki exits.


def watch(on_sleep, on_wake, load=ctypes.CDLL, platform=sys.platform):
    """Call on_sleep(allow) and on_wake(). allow() must be called soon after."""
    if platform != "darwin":
        return False
    try:
        kit, core = load(_FRAMEWORK.format("IOKit")), load(_FRAMEWORK.format("CoreFoundation"))
        kit.IORegisterForSystemPower.restype = c_uint32
        kit.IORegisterForSystemPower.argtypes = [
            c_void_p, POINTER(c_void_p), _CALLBACK, POINTER(c_uint32)]
        kit.IOAllowPowerChange.restype = c_int
        kit.IOAllowPowerChange.argtypes = [c_uint32, c_ssize_t]
        kit.IONotificationPortGetRunLoopSource.restype = c_void_p
        kit.IONotificationPortGetRunLoopSource.argtypes = [c_void_p]
        core.CFRunLoopGetMain.restype = c_void_p
        core.CFRunLoopGetMain.argtypes = []
        core.CFRunLoopAddSource.restype = None
        core.CFRunLoopAddSource.argtypes = [c_void_p, c_void_p, c_void_p]
        modes = c_void_p.in_dll(core, "kCFRunLoopCommonModes")
        root = c_uint32(0)

        def received(_refcon, _service, message, argument):
            if message in (CAN_SLEEP, WILL_SLEEP):
                def allow():
                    kit.IOAllowPowerChange(root, argument or 0)
                if message == CAN_SLEEP:
                    allow()
                    return
                try:
                    on_sleep(allow)
                except Exception:
                    allow()
                    raise
            elif message == HAS_POWERED_ON:
                on_wake()

        callback, port, notifier = _CALLBACK(received), c_void_p(), c_uint32()
        root.value = kit.IORegisterForSystemPower(None, byref(port), callback, byref(notifier))
        if not root.value:
            return False
        _keep.extend((kit, core, callback, port, notifier, root))
        core.CFRunLoopAddSource(core.CFRunLoopGetMain(),
                                kit.IONotificationPortGetRunLoopSource(port), modes)
        return True
    except (OSError, AttributeError, ValueError):
        return False
