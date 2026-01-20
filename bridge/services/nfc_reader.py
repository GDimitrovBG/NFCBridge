"""NFC Reader service using pyscard."""
import threading
import time
from typing import Optional, Callable
from datetime import datetime

try:
    from smartcard.System import readers
    from smartcard.util import toHexString
    from smartcard.Exceptions import CardConnectionException, NoCardException
    PYSCARD_AVAILABLE = True
except ImportError:
    PYSCARD_AVAILABLE = False
    print("Warning: pyscard not available. Install with: pip install pyscard")

class NFCReader:
    """NFC Reader service using pyscard."""
    
    def __init__(self, on_scan_callback: Optional[Callable[[str], None]] = None):
        self.on_scan_callback = on_scan_callback
        self.reading = False
        self.reader_thread: Optional[threading.Thread] = None
        self.current_reader = None
        self.current_connection = None
        self.last_uid: Optional[str] = None
        self.last_scan_time: Optional[float] = None
        
    def is_available(self) -> bool:
        """Check if pyscard is available."""
        return PYSCARD_AVAILABLE
    
    def list_readers(self) -> list[str]:
        """List available NFC readers."""
        if not PYSCARD_AVAILABLE:
            return []
        
        try:
            reader_list = readers()
            return [str(reader) for reader in reader_list]
        except Exception as e:
            print(f"Error listing readers: {e}")
            return []
    
    def start_reading(self, reader_name: Optional[str] = None) -> bool:
        """Start reading from NFC reader."""
        if not PYSCARD_AVAILABLE:
            print("pyscard is not available")
            return False
        
        if self.reading:
            print("Already reading")
            return False
        
        try:
            reader_list = readers()
            if not reader_list:
                print("No NFC readers found")
                print("Make sure your NFC reader is connected and PC/SC drivers are installed")
                return False
            
            print(f"Found {len(reader_list)} NFC reader(s): {[str(r) for r in reader_list]}")
            
            # Select reader
            if reader_name:
                self.current_reader = next(
                    (r for r in reader_list if str(r) == reader_name),
                    None
                )
                if not self.current_reader:
                    print(f"Reader '{reader_name}' not found. Available: {[str(r) for r in reader_list]}")
                    return False
            else:
                self.current_reader = reader_list[0]  # Use first available
                print(f"Using first available reader: {self.current_reader}")
            
            print(f"Starting NFC reader: {self.current_reader}")
            self.reading = True
            self.reader_thread = threading.Thread(target=self._read_loop, daemon=True)
            self.reader_thread.start()
            print("NFC reader thread started")
            return True
            
        except Exception as e:
            print(f"Error starting reader: {e}")
            import traceback
            traceback.print_exc()
            self.reading = False
            return False
    
    def stop_reading(self):
        """Stop reading from NFC reader."""
        self.reading = False
        if self.current_connection:
            try:
                self.current_connection.disconnect()
            except:
                pass
        self.current_connection = None
        self.current_reader = None
        
        if self.reader_thread:
            self.reader_thread.join(timeout=1.0)
        self.reader_thread = None
    
    def _read_loop(self):
        """Main reading loop."""
        while self.reading:
            try:
                # Try to connect to card
                connection = self.current_reader.createConnection()
                connection.connect()
                
                # Get ATR (Answer To Reset) - contains card info
                atr = connection.getATR()
                
                # Try to read UID using different methods
                uid = self._extract_uid(connection, atr)
                
                if uid and uid != self.last_uid:
                    # New card detected
                    self.last_uid = uid
                    self.last_scan_time = time.time()
                    
                    print(f"✓ NFC Scan detected: {uid}")
                    
                    if self.on_scan_callback:
                        self.on_scan_callback(uid)
                
                connection.disconnect()
                
                # Small delay before next check
                time.sleep(0.1)
                
            except NoCardException:
                # No card present, wait a bit
                time.sleep(0.5)
            except CardConnectionException as e:
                # Card connection error, wait and retry
                print(f"Card connection error: {e}")
                time.sleep(0.5)
            except Exception as e:
                print(f"Error in read loop: {e}")
                time.sleep(1.0)
    
    def _extract_uid(self, connection, atr) -> Optional[str]:
        """Extract UID from card using various methods."""
        try:
            # Method 1: Try to read UID using standard APDU commands
            # For MIFARE cards, use GET_DATA command
            try:
                # SELECT command for MIFARE
                select_cmd = [0xFF, 0xCA, 0x00, 0x00, 0x00]
                data, sw1, sw2 = connection.transmit(select_cmd)
                
                if sw1 == 0x90 and sw2 == 0x00 and data:
                    # UID found in response
                    uid_hex = ''.join([f'{b:02X}' for b in data])
                    return uid_hex
            except:
                pass
            
            # Method 2: Try to extract from ATR
            if atr:
                # ATR sometimes contains UID
                atr_hex = toHexString(atr)
                # Look for patterns that might be UID
                # This is device-specific
            
            # Method 3: Try different card types
            # ISO14443 Type A cards
            try:
                # REQA command
                reqa_cmd = [0x26]  # REQA for ISO14443 Type A
                data, sw1, sw2 = connection.transmit(reqa_cmd)
                # Process response...
            except:
                pass
            
            return None
            
        except Exception as e:
            print(f"Error extracting UID: {e}")
            return None
    
    def get_status(self) -> dict:
        """Get reader status."""
        return {
            "reading": self.reading,
            "reader": str(self.current_reader) if self.current_reader else None,
            "last_uid": self.last_uid,
            "last_scan_time": self.last_scan_time,
            "available": PYSCARD_AVAILABLE,
        }
